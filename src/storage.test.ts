import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEY, loadSave, resetMemoryForTests, setPersistence, updateSave } from './storage'

function fakeStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() { return m.size },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  }
}

describe('хранилище', () => {
  beforeEach(() => resetMemoryForTests())
  afterEach(() => vi.unstubAllGlobals())

  it('без localStorage не падает и держит данные в памяти', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(loadSave().days).toEqual({})
    expect(updateSave({ soundOn: false })).toBe(false)
    expect(loadSave().soundOn).toBe(false)
  })

  it('если localStorage бросает ошибку — тоже не падает', () => {
    const boom = () => { throw new Error('закрыто') }
    vi.stubGlobal('localStorage', { getItem: boom, setItem: boom })
    expect(() => loadSave()).not.toThrow()
    expect(updateSave({ soundOn: false })).toBe(false)
  })

  it('пишет и читает под ключом mindloop.v1, схема версионирована, поля под будущее на месте', () => {
    const s = fakeStorage()
    vi.stubGlobal('localStorage', s)
    const rec = { date: '2026-12-01', memorized: true, yesterday: null, tasks: { find: { correct: 5, total: 6 } } }
    expect(updateSave({ days: { '2026-12-01': rec } })).toBe(true)
    expect(STORAGE_KEY).toBe('mindloop.v1')
    const raw = JSON.parse(s.getItem('mindloop.v1')!)
    expect(raw.v).toBe(1)
    expect(raw.schema).toBe(2)
    expect(raw).toHaveProperty('training')
    expect(raw).toHaveProperty('cards')
    expect(raw).toHaveProperty('probes')
    resetMemoryForTests()
    expect(loadSave().days['2026-12-01']).toEqual(rec)
  })

  it('испорченные данные не ломают игру', () => {
    const s = fakeStorage()
    s.setItem(STORAGE_KEY, '{не json')
    vi.stubGlobal('localStorage', s)
    expect(loadSave().days).toEqual({})
    s.setItem(STORAGE_KEY, JSON.stringify({ v: 1, days: { x: 5, y: { tasks: 3 } } }))
    expect(Object.keys(loadSave().days)).toEqual(['y'])
  })

  it('тестовый режим не трогает localStorage', () => {
    const s = fakeStorage()
    vi.stubGlobal('localStorage', s)
    setPersistence(false)
    expect(updateSave({ soundOn: false })).toBe(false)
    expect(s.getItem(STORAGE_KEY)).toBeNull()
  })

  it('миграция со старых данных 0.2 (схема 1): вызов дня, ход и «Как играть» не теряются, тренировка получает запасные значения', () => {
    const legacy = {
      v: 1, schema: 1, soundOn: false,
      days: {
        '2026-12-01': { date: '2026-12-01', memorized: true, yesterday: null, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 8, total: 8 }, count: { correct: 3, total: 6 } } },
        '2026-12-02': { date: '2026-12-02', memorized: true, yesterday: { correct: 4, total: 5 }, tasks: { find: { correct: 6, total: 6 } }, recall: { correct: 1, total: 1 } },
      },
      progress: { date: '2026-12-03', hadYesterday: true, n: 2, done: 3, correct: 2, tasks: { find: { correct: 6, total: 6 } }, yesterday: { correct: 3, total: 5 } },
      seenHowTo: { find: true, blink: true },
      training: { levels: {}, blocks: [] }, cards: [], probes: [],
    }
    const s = fakeStorage()
    s.setItem(STORAGE_KEY, JSON.stringify(legacy))
    vi.stubGlobal('localStorage', s)
    const got = loadSave()
    expect(got.schema).toBe(2)
    expect(got.soundOn).toBe(false)
    expect(got.days['2026-12-01']).toEqual(legacy.days['2026-12-01'])
    expect(got.days['2026-12-02']?.recall).toEqual({ correct: 1, total: 1 })
    expect(got.progress).toMatchObject({ date: '2026-12-03', n: 2, done: 3, correct: 2 })
    expect(got.seenHowTo).toEqual({ find: true, blink: true })
    expect(got.training).toMatchObject({ levels: {}, blocks: [], days: [1, 3, 6], session: null, done: [], lastPlan: [], acc: {} })
    expect(got.probes).toEqual([])
    // запись после миграции сохраняет всё прежнее и ставит схему 2
    expect(updateSave({ soundOn: true })).toBe(true)
    const raw = JSON.parse(s.getItem(STORAGE_KEY)!)
    expect(raw.schema).toBe(2)
    expect(Object.keys(raw.days)).toEqual(['2026-12-01', '2026-12-02'])
    expect(raw.progress.done).toBe(3)
    expect(raw.training.days).toEqual([1, 3, 6])
  })

  it('данные 0.3 читаются как есть: уровни, ход тренировки, дни и замеры', () => {
    const s = fakeStorage()
    const training = {
      levels: { find: 7, blink: 40, shift: 'x' }, acc: { find: { c: 4, t: 5 } },
      blocks: [{ date: '2026-12-07', task: 'find', level: 6, correct: 9, total: 10 }, 5],
      days: [2, 4, 9], done: ['2026-12-07'], lastPlan: ['find'],
      session: { kind: 'train', id: 'a', startedOn: '2026-12-09', seed: 'q', plan: ['find', 'shift', 'count', 'next'], block: 1, set: 2, done: 3, correct: 2, blockFrom: 4, blockCorrect: 10, blockTotal: 20, log: [{ task: 'find', correct: 40, total: 50, from: 6, to: 7 }], partial: {} },
    }
    const probes = [{ date: '2026-12-07', index: 0, stop: { acc: 90, rt: 500, hits: 40, misses: 3, falseAlarms: 4, total: 70 }, back: { span: 5, tries: 7 } }, { nope: 1 }]
    s.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema: 2, days: {}, training, probes }))
    vi.stubGlobal('localStorage', s)
    const got = loadSave()
    expect(got.training.levels).toEqual({ find: 7 }) // выход за 1..20 и не числа отбрасываются
    expect(got.training.days).toEqual([2, 4])
    expect(got.training.blocks).toHaveLength(1)
    expect(got.training.session).toMatchObject({ block: 1, set: 2, done: 3, correct: 2 })
    expect(got.training.session?.log).toHaveLength(1)
    expect(got.probes).toHaveLength(1)
    expect(got.probes[0]?.stop?.acc).toBe(90)
  })
})
