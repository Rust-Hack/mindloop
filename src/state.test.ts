import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CardState } from './lib/piggy'

/** Хранилище телефона в памяти; `full` — телефон перестал сохранять. */
function fake() {
  const m = new Map<string, string>()
  const box = {
    full: false, clear: () => m.clear(), getItem: (k: string) => m.get(k) ?? null, key: (i: number) => [...m.keys()][i] ?? null, removeItem: (k: string) => void m.delete(k),
    setItem: (k: string, v: string) => { if (box.full) throw new Error('quota'); m.set(k, v) }, get length() { return m.size },
  }
  return box
}
const card: CardState = { id: 'w:apple', set: 'words', box: 3, due: '2026-12-25', seen: 5, last: '2026-12-21' }

describe('запись состояния', () => {
  let ls: ReturnType<typeof fake>
  beforeEach(() => { ls = fake(); vi.stubGlobal('localStorage', ls); vi.resetModules() })
  const load = async () => ({ st: await import('./state'), key: (await import('./storage')).STORAGE_KEY })

  it('другое окно записало своё: принятый подбор его не затирает, старое окно больше не пишет', async () => {
    const { st, key } = await load()
    st.patch({ cards: [] })
    const other = JSON.stringify({ ...JSON.parse(ls.getItem(key) as string), cards: [card] })
    ls.setItem(key, other)
    const t = st.getTraining()
    expect(st.acceptTraining({ ...t, trials: { count: { q: 15, s: 6 } } }, ['count'])).toBe(false)
    expect(st.hasConflict()).toBe(true)
    st.patch({ cards: [] })
    st.refresh()
    expect(ls.getItem(key)).toBe(other)
  })

  it('телефон не сохранил: подбор не принят, прежнее состояние цело, экрана про второе окно нет', async () => {
    const { st, key } = await load()
    st.patch({ cards: [card] })
    const before = ls.getItem(key)
    ls.full = true
    const t = st.getTraining()
    expect(st.acceptTraining({ ...t, trials: { count: { q: 15, s: 6 } } }, ['count'])).toBe(false)
    expect(st.getTraining().trials).toEqual({})
    ls.full = false
    expect(ls.getItem(key)).toBe(before)
    st.refresh()
    expect(st.hasConflict()).toBe(false)
    expect(st.acceptTraining({ ...t, trials: { count: { q: 15, s: 6 } } }, ['count'])).toBe(true)
    expect(JSON.parse(ls.getItem(key) as string).training.trials.count).toMatchObject({ q: 15, s: 6 })
  })

  /** Телефон с идущим тестом, метками и обычным прогрессом. */
  const withPilot = async () => {
    const a = await load()
    a.st.patch({ cards: [card], training: { ...a.st.getTraining(), levels: { count: 6 } } })
    expect(a.st.startPilot()).toBe(true)
    a.st.beginCall(a.st.today(), false)
    expect(ls.getItem(a.key)).toContain('"pt":')
    const { pilot: _p, progress, ...rest } = JSON.parse(ls.getItem(a.key) as string) as Record<string, unknown> & { progress: Record<string, unknown> }
    void _p
    const { pt: _pt, ...clean } = progress
    void _pt
    return { ...a, control: { ...rest, progress: clean, pilot: null } }
  }

  it('удалить итог теста: в сохранении нет ни его, ни меток, остальное то же', async () => {
    const { st, key, control } = await withPilot()
    st.deletePilot()
    expect(st.deleteFailed()).toBe(false)
    expect(JSON.parse(ls.getItem(key) as string)).toEqual(control)
    vi.resetModules()
    expect((await load()).st.getSave().pilot).toBeNull()
  })

  it('телефон не записал удаление: не говорим «удалено», новый тест не начинаем, счёт стоит; повтор удаляет', async () => {
    const { st, key, control } = await withPilot()
    const before = ls.getItem(key)
    ls.full = true
    st.deletePilot()
    expect(st.deleteFailed()).toBe(true)
    expect(st.pilotView()).toBeNull()
    expect(st.startPilot()).toBe(false)
    st.deletePilot()
    expect(st.deleteFailed()).toBe(true)
    expect(ls.getItem(key)).toBe(before)
    ls.full = false
    st.deletePilot()
    expect(st.deleteFailed()).toBe(false)
    expect(JSON.parse(ls.getItem(key) as string)).toEqual(control)
    expect(st.startPilot()).toBe(true)
  })

  it('сохранения в телефоне уже нет и записать нельзя: «Игра сохранена» не обещаем', async () => {
    const { st, key } = await withPilot()
    ls.removeItem(key)
    ls.full = true
    st.deletePilot()
    expect(st.deleteFailed()).toBe(true)
  })

  it('запись снова заработала в том же окне: удаление уходит раньше всего, без нового нажатия', async () => {
    const { st, key } = await withPilot()
    ls.full = true
    st.deletePilot()
    ls.full = false
    st.refresh()
    expect(st.deleteFailed()).toBe(false)
    expect(JSON.parse(ls.getItem(key) as string).pilot).toBeNull()
    expect(ls.getItem(key)).not.toContain('"pt":')
  })

  it('удаление не записалось, а другое окно записало своё: поверх него не пишем', async () => {
    const { st, key } = await withPilot()
    ls.full = true
    st.deletePilot()
    ls.full = false
    const other = JSON.stringify({ ...JSON.parse(ls.getItem(key) as string), soundOn: false })
    ls.setItem(key, other)
    st.refresh()
    st.deletePilot()
    expect(st.hasConflict()).toBe(true)
    expect(ls.getItem(key)).toBe(other)
  })

  it('срок хранения вышел, а телефон не записал: при следующей записи итог всё равно уходит', async () => {
    const { key } = await withPilot()
    const s = JSON.parse(ls.getItem(key) as string) as { pilot: { start: string; last: string } }
    s.pilot = { ...s.pilot, start: '2026-01-01', last: '2026-01-02' }
    ls.setItem(key, JSON.stringify(s))
    ls.full = true
    vi.resetModules()
    const { st } = await load()
    expect(st.pilotView()).toBeNull()
    expect(st.deleteFailed()).toBe(true)
    ls.full = false
    st.refresh()
    expect(st.deleteFailed()).toBe(false)
    expect(JSON.parse(ls.getItem(key) as string).pilot).toBeNull()
  })
})
