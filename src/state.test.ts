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
})
