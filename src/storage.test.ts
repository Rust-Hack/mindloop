import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newPilot } from './lib/pilot'
import { STORAGE_KEY, changedOutside, loadSave, resetMemoryForTests, setPersistence, updateSave } from './storage'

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
    expect(raw.schema).toBe(8)
    expect(raw).toHaveProperty('training')
    expect(raw).toHaveProperty('cards')
    expect(raw).toHaveProperty('piggy')
    expect(raw).toHaveProperty('probes')
    resetMemoryForTests()
    expect(loadSave().days['2026-12-01']).toEqual(rec)
  })

  it('испорченные данные не ломают игру', () => {
    const s = fakeStorage()
    s.setItem(STORAGE_KEY, '{не json')
    vi.stubGlobal('localStorage', s)
    expect(loadSave().days).toEqual({})
    s.setItem(STORAGE_KEY, JSON.stringify({ v: 1, days: { x: 5, y: { tasks: 3 }, '2026-12-01': { tasks: 3 } } }))
    expect(Object.keys(loadSave().days)).toEqual(['2026-12-01'])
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
    expect(got.schema).toBe(8)
    expect(got.piggy).toEqual({ sets: [], day: '', newDone: 0, revDone: 0, revOk: 0 })
    expect(got.cards).toEqual([])
    expect(got.soundOn).toBe(false)
    expect(got.days['2026-12-01']).toEqual(legacy.days['2026-12-01'])
    expect(got.days['2026-12-02']?.recall).toEqual({ correct: 1, total: 1 })
    expect(got.progress).toMatchObject({ date: '2026-12-03', n: 2, done: 3, correct: 2 })
    expect(got.seenHowTo).toEqual({ find: true })
    expect(got.training).toMatchObject({ levels: {}, blocks: [], days: [1, 3, 6], session: null, done: [], lastPlan: [], acc: {} })
    expect(got.probes).toEqual([])
    // запись после миграции сохраняет всё прежнее и ставит схему 3
    expect(updateSave({ soundOn: true })).toBe(true)
    const raw = JSON.parse(s.getItem(STORAGE_KEY)!)
    expect(raw.schema).toBe(8)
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

  it('миграция 0.4 → 0.5 (схема 2 → 3): вызов дня, тренировка, замер и ход не теряются; Копилка получает запасные значения', () => {
    const s = fakeStorage()
    const old = {
      v: 1, schema: 2, soundOn: false,
      days: { '2026-12-05': { date: '2026-12-05', memorized: true, yesterday: { correct: 4, total: 5 }, tasks: { find: { correct: 6, total: 6 }, blink: { correct: 7, total: 8 }, count: { correct: 5, total: 6 } } } },
      progress: { date: '2026-12-06', hadYesterday: true, n: 3, done: 4, correct: 4, tasks: { find: { correct: 6, total: 6 } }, yesterday: { correct: 5, total: 5 } },
      seenHowTo: { find: true },
      training: {
        levels: { find: 9, shift: 4 }, acc: { find: { c: 3, t: 4 } }, days: [1, 4], done: ['2026-12-03'], lastPlan: ['find', 'shift'],
        blocks: [{ date: '2026-12-03', task: 'find', level: 8, correct: 9, total: 10 }],
        session: { kind: 'train', id: 'x', startedOn: '2026-12-06', seed: 'q', plan: ['find', 'shift', 'count', 'next'], block: 2, set: 1, done: 5, correct: 4, blockFrom: 4, blockCorrect: 8, blockTotal: 10, log: [{ task: 'find', correct: 40, total: 50, from: 8, to: 9 }], partial: {} },
      },
      cards: [], probes: [{ date: '2026-12-01', index: 0, back: { span: 6, tries: 8 } }],
    }
    s.setItem(STORAGE_KEY, JSON.stringify(old))
    vi.stubGlobal('localStorage', s)
    const got = loadSave()
    expect(got.schema).toBe(8)
    expect(got.soundOn).toBe(false)
    expect(got.days).toEqual(old.days)
    expect(got.progress).toMatchObject({ date: '2026-12-06', done: 0, n: 3, correct: 0 }) // шаг 3 прежнего состава — «Где мигнуло»: с версии 1.5 оно начинается заново
    expect(got.training.levels).toEqual({ find: 9, shift: 4 })
    expect(got.training.days).toEqual([1, 4])
    expect(got.training.done).toEqual(['2026-12-03'])
    expect(got.training.session).toMatchObject({ block: 2, set: 1, done: 5, correct: 4 })
    expect(got.probes).toEqual(old.probes)
    expect(got.cards).toEqual([])
    expect(got.piggy).toEqual({ sets: [], day: '', newDone: 0, revDone: 0, revOk: 0 })
    // после записи на диске схема 3, а всё прежнее на месте
    expect(updateSave({ soundOn: true })).toBe(true)
    const raw = JSON.parse(s.getItem(STORAGE_KEY)!)
    expect(raw.schema).toBe(8)
    expect(raw.days).toEqual(old.days)
    expect(raw.training.session.block).toBe(2)
    expect(raw.probes).toEqual(old.probes)
    expect(raw.piggy.sets).toEqual([])
  })

  it('данные Копилки читаются как есть; испорченные карточки и неизвестные наборы отбрасываются', () => {
    const s = fakeStorage()
    const cards = [
      { id: 'w:apple', set: 'words', box: 3, due: '2026-12-10', seen: 2, last: '2026-12-03' },
      { id: 'c:BY', set: 'countries', box: 9, due: '2026-12-10', seen: 1, last: '2026-12-03' },
      { id: 'x:1', set: 'songs', box: 1, due: '2026-12-10', seen: 1, last: '' },
      { id: 'w:book', set: 'words', box: 1, seen: 1 },
      7,
      { id: 'w:apple', set: 'words', box: 4, due: '2026-12-20', seen: 3, last: '2026-12-10' },
    ]
    s.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema: 3, cards, piggy: { sets: ['countries', 'songs', 'words'], day: '2026-12-10', newDone: 4, revDone: -2 } }))
    vi.stubGlobal('localStorage', s)
    const got = loadSave()
    expect(got.cards).toEqual([{ id: 'w:apple', set: 'words', box: 4, due: '2026-12-20', seen: 3, last: '2026-12-10' }])
    expect(got.piggy).toEqual({ sets: ['words', 'countries'], day: '2026-12-10', newDone: 4, revDone: 0, revOk: 0 })
  })

  it('схема 3 (без друзей) открывается без потерь: всё старое на месте, друзья — запасные значения', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const rec = { date: '2026-12-01', memorized: true, yesterday: null, tasks: { find: { correct: 5, total: 6 } } }
    const old = { v: 1, schema: 3, days: { '2026-12-01': rec }, soundOn: false, progress: null, seenHowTo: { find: true }, piggy: { sets: ['words'], day: '', newDone: 0, revDone: 0, revOk: 0 }, cards: [{ id: 'w1', set: 'words', box: 2, due: '2026-12-09', seen: 3, last: '2026-12-02' }] }
    st.setItem('mindloop.v1', JSON.stringify(old))
    const s = loadSave()
    expect(s.days['2026-12-01']?.tasks.find).toEqual({ correct: 5, total: 6 })
    expect(s.soundOn).toBe(false)
    expect(s.seenHowTo).toEqual({ find: true })
    expect(s.cards).toHaveLength(1)
    expect(s.friends).toEqual({ on: null, device: '', secret: '', name: '', invite: '', since: '', chats: [], sent: [], pending: '', cache: null, notice: '' })
  })

  it('друзья: личность и согласие переживают запись и чтение; кривые поля заменяются запасными', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const friends = { on: true, device: '123e4567-e89b-12d3-a456-426614174000', secret: 'a'.repeat(32), name: 'Аня', invite: 'abcdef0123', since: '2026-12-04', chats: ['-100500'], sent: ['2026-12-05'], pending: 'fedcba9876', cache: { day: '2026-12-05', played: 2, total: 3 }, notice: '' }
    updateSave({ friends })
    resetMemoryForTests()
    expect(loadSave().friends).toEqual(friends)
    st.setItem('mindloop.v1', JSON.stringify({ v: 1, friends: { on: true, device: 'не-uuid', secret: 'коротко', invite: 'zzz', pending: 'q' } }))
    resetMemoryForTests()
    expect(loadSave().friends).toMatchObject({ on: null, device: '', secret: '', invite: '', pending: '' })
  })

  it('замер, начатый в прошлых версиях, переезжает из `session` в своё место и не мешает тренировке', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const probe = { kind: 'probe', id: 'p', startedOn: '2026-12-05', seed: 'probe', plan: ['stop', 'rulefind', 'back'], block: 1, set: 0, done: 0, correct: 0, blockFrom: 0, blockCorrect: 0, blockTotal: 0, log: [], partial: { back: { span: 5, tries: 6 } } }
    st.setItem('mindloop.v1', JSON.stringify({ v: 1, schema: 4, training: { levels: { find: 7 }, session: probe } }))
    resetMemoryForTests()
    const t = loadSave().training
    expect(t.session).toBeNull()
    expect(t.probe).toMatchObject({ kind: 'probe', block: 1 })
    expect(t.levels.find).toBe(7)
  })

  it('схема 4 → 6: дни, начатый вызов, карточки, уровни и друзья целы; капсулы, проб и теста ещё нет', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const day = { date: '2026-12-20', memorized: true, yesterday: { correct: 4, total: 5 }, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 7, total: 8 }, count: { correct: 4, total: 6 } }, recall: { correct: 1, total: 1 } }
    const progress = { date: '2026-12-21', hadYesterday: true, n: 2, done: 0, correct: 0, tasks: { find: { correct: 6, total: 6 } }, yesterday: { correct: 3, total: 5 } }
    const card = { id: 'w:apple', set: 'words', box: 3, due: '2026-12-25', seen: 4, last: '2026-12-18' }
    const friends = { on: true, device: '123e4567-e89b-12d3-a456-426614174000', secret: 'a'.repeat(32), name: 'Аня', invite: 'abcdef0123', since: '2026-12-04', chats: [], sent: ['2026-12-20'], pending: '', cache: null, notice: '' }
    st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema: 4, soundOn: false, days: { '2026-12-20': day }, progress, cards: [card], training: { levels: { find: 7 } }, friends, seenHowTo: { find: true } }))
    resetMemoryForTests()
    const got = loadSave()
    expect(got).toMatchObject({ schema: 8, soundOn: false, pilot: null, capsule: null, capsules: [], carry: null, capsuleSize: 3, capsuleAsked: false })
    expect(got.days['2026-12-20']).toEqual(day)
    expect(got.progress).toEqual(progress) // без `v`: доиграется старым составом
    expect(got.cards).toEqual([card])
    expect(got.training.levels).toEqual({ find: 7 })
    expect(got.friends).toEqual(friends)
    updateSave({ soundOn: true })
    resetMemoryForTests()
    expect(loadSave().days['2026-12-20']).toEqual(day)
  })

  it('капсула переживает запись и чтение целиком; испорченная не мешает остальному', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const capsule = { id: 'a', day: '2026-12-21', madeOn: '2026-12-21', madeAt: 1_797_876_000_000, pairs: [{ word: 'маяк', glyph: 'star-blue', story: 'Сцена.' }, { word: 'ключ', glyph: 'circle-green', back: true }], forecast: null, answers: [{ glyph: null, hinted: true }], hintNow: true, openedAt: 1_797_940_000_000 }
    const done = { day: '2026-12-20', openedOn: '2026-12-21', hours: 14, size: 3, forecast: 2, built: 1, hinted: 1, missed: 1, words: ['мост'] }
    updateSave({ capsule, capsules: [done], carry: { word: 'мост', glyph: 'square-red' }, capsuleSize: 5, capsuleAsked: true })
    resetMemoryForTests()
    expect(loadSave()).toMatchObject({ capsule, capsules: [done], carry: { word: 'мост', glyph: 'square-red' }, capsuleSize: 5, capsuleAsked: true })
    for (const bad of [{ ...capsule, pairs: [] }, { ...capsule, pairs: [{ word: 'маяк', glyph: 'нет такого' }] }, { ...capsule, madeAt: 0 }, 'строка']) {
      st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema: 5, soundOn: false, capsule: bad, capsules: [1, done] }))
      resetMemoryForTests()
      expect(loadSave()).toMatchObject({ capsule: null, capsules: [done], soundOn: false })
    }
  })

  it('ошибки для разбора переживают запись и чтение; без примера внутри — отбрасываются', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const a = { id: 'a', date: '2026-12-21', from: 'day' as const, level: 8, late: true, picked: null, count: { terms: [37, 8, 5], ops: ['+' as const, '−' as const], answer: 40, options: [40, 41, 42, 39] } }
    const b = { id: 'b', date: '2026-12-21', from: 'train' as const, level: 9, late: false, picked: '12', next: { kind: 'num' as const, shown: ['4', '7', '6', '9', '8'], options: ['11', '12'], answer: '11', steps: [3, -1] }, done: true }
    updateSave({ misses: [a, b] })
    resetMemoryForTests()
    expect(loadSave().misses).toEqual([a, b])
    st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema: 5, misses: [{ id: 'x', date: '2026-12-21' }, { ...a, count: { terms: [1], ops: [], answer: 1 } }, 7, a] }))
    resetMemoryForTests()
    expect(loadSave().misses).toEqual([a])
  })

  it('схема 5 → 7: законченный и начатый день, капсула, карточки, занятие «Дворца», замер, друзья — без потерь; новые поля пустые', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const session = { kind: 'train', id: 'i', startedOn: '2026-12-21', seed: 'x', plan: ['palace', 'find'], format: 'short', block: 0, set: 0, done: 0, correct: 0, blockFrom: 6, blockCorrect: 0, blockTotal: 0, log: [], partial: {}, palace: { phase: 'recall', i: 2, waitEnd: 0, results: [true, false] } }
    const old = {
      v: 1, schema: 5, soundOn: false, capsuleSize: 5, capsuleAsked: true,
      progress: { date: '2026-12-21', v: 2, hadYesterday: false, n: 1, done: 0, correct: 0, tasks: { find: { correct: 6, total: 6 } }, yesterday: null },
      capsule: { id: 'a', day: '2026-12-21', madeOn: '2026-12-21', madeAt: 1_797_876_000_000, pairs: [{ word: 'маяк', glyph: 'star-blue' }], forecast: 1, answers: [], hintNow: false },
      capsules: [{ day: '2026-12-20', openedOn: '2026-12-21', hours: 14, size: 3, forecast: 2, built: 1, hinted: 1, missed: 1, words: ['мост'] }],
      cards: [{ id: 'w:apple', set: 'words', box: 3, due: '2026-12-25', seen: 4, last: '2026-12-18', pick: 1, self: 2, gap: 7 }],
      training: { levels: { count: 6 }, acc: { count: { c: 4, t: 5 } }, blocks: [{ date: '2026-12-20', task: 'count', level: 6, correct: 10, total: 10 }], days: [1, 3], done: ['2026-12-19'], short: ['2026-12-20'], lastPlan: ['count'], session, probe: null },
    }
    st.setItem(STORAGE_KEY, JSON.stringify(old))
    resetMemoryForTests()
    const got = loadSave()
    expect(got).toMatchObject({ ...old, schema: 8, pilot: null, training: { ...old.training, trials: {}, fitNo: {} } })
    // повторное чтение после записи ничего не меняет
    updateSave({ soundOn: false })
    resetMemoryForTests()
    expect(loadSave()).toEqual(got)
  })

  it('пробы уровня и метки переживают запись; испорченная проба отбрасывается одна, уровни целы', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const training = { levels: { count: 6, blink: 6 }, trials: { count: { q: 15, s: 6, on: true, pt: 1 }, blink: { q: 8, s: 6 }, find: { q: 99, s: 4 }, next: 'нет', order: { q: 5, s: 5 } }, fitNo: { find: '2026-12-21', next: 7 }, blocks: [{ date: '2026-12-21', task: 'count', level: 15, correct: 9, total: 10, fit: true }] }
    st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema: 6, training }))
    resetMemoryForTests()
    const t = loadSave().training
    expect(t.trials).toEqual({ count: { q: 15, s: 6, gen: 1, on: true, pt: 1 } }) // «Где мигнуло» до схемы 8 — по прежним правилам, начинаем заново
    expect(t.fitNo).toEqual({ find: '2026-12-21' })
    expect(t.levels).toEqual({ count: 6 })
    expect(t.blocks[0]).toHaveProperty('fit', true)
  })

  it('схема 7 → 8: начатый подход «Где мигнуло» — сначала и с обычного уровня; подход другого задания не тронут', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const session = { kind: 'train', id: 'i', startedOn: '2026-12-21', seed: 'x', plan: ['blink', 'find'], format: 'short', set: 2, done: 5, correct: 4, blockFrom: 12, blockCorrect: 18, blockTotal: 20, log: [], partial: {} }
    const read = (schema: number, block: number) => { st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema, training: { levels: { blink: 12 }, session: { ...session, block } } })); resetMemoryForTests(); return loadSave().training }
    expect(read(7, 0)).toMatchObject({ levels: {}, session: { set: 0, done: 0, correct: 0, blockFrom: 4, blockCorrect: 0, blockTotal: 0 } })
    expect(read(7, 1)).toMatchObject({ levels: {}, session: { done: 5, correct: 4, blockFrom: 12 } })
    expect(read(8, 0)).toMatchObject({ levels: { blink: 12 }, session: { done: 5, correct: 4, blockFrom: 12 } })
  })

  it('схема 7 → 8: вызов посреди «Где мигнуло» — это задание сначала; остальные шаги и ответы целы', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const p = (n: number) => ({ v: 2, date: '2026-12-22', hadYesterday: false, n, done: 5, correct: 4, tasks: { find: { correct: 6, total: 6 } }, yesterday: null })
    const read = (schema: number, n: number) => { st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema, progress: p(n), old: { ...p(n), date: '2026-12-21' } })); resetMemoryForTests(); return loadSave() }
    const zero = { n: 2, done: 0, correct: 0, tasks: p(2).tasks }
    expect(read(7, 2)).toMatchObject({ progress: zero, old: zero })
    expect(read(7, 3)).toMatchObject({ progress: { done: 5, correct: 4 }, old: { done: 5 } })
    expect(read(8, 2)).toMatchObject({ progress: { done: 5, correct: 4 } })
  })

  it('«Итоги теста»: переживают запись; испорченный раздел отбрасывается один, лишнего внутрь не берём', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const p = { ...newPilot('2026-12-21'), last: '2026-12-23', days: [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], stop: 'done' as const, first: { made: 1, due: 2, ready: true as const, open: 2, done: 2 }, week: [2], piggy: { secs: 130.5, runs: 1 } }
    updateSave({ pilot: p, soundOn: false })
    resetMemoryForTests()
    expect(loadSave().pilot).toEqual(p)
    for (const bad of [7, 'строка', [], {}, { start: 'вчера' }]) {
      st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema: 6, soundOn: false, training: { levels: { find: 7 } }, pilot: bad }))
      resetMemoryForTests()
      expect(loadSave()).toMatchObject({ pilot: null, soundOn: false, training: { levels: { find: 7 } } })
    }
    st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema: 6, pilot: { ...p, days: 'x', calls: { started: -4 }, name: 'СЕКРЕТ', words: ['СЕКРЕТ'] } }))
    resetMemoryForTests()
    const got = loadSave().pilot
    expect(got).toMatchObject({ start: '2026-12-21', calls: { started: 0, answered: 0, done: 0 }, week: [2] })
    expect(got?.days).toHaveLength(14)
    expect(JSON.stringify(got)).not.toContain('СЕКРЕТ')
  })

  it('второе окно: чужая запись замечена, своя — нет', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    updateSave({ soundOn: false })
    expect(changedOutside()).toBe(false)
    st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema: 6, soundOn: true }))
    expect(changedOutside()).toBe(true)
  })
  it('схема 7: метки подходов читаются, старые подходы без них и мусор в метке игру не ломают', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const b = { date: '2026-12-21', task: 'count', level: 15, correct: 7, total: 10 }
    st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema: 6, training: { levels: { count: 6 }, blocks: [b, { ...b, back: true, called: true }, { ...b, back: 'да', called: 1 }] } }))
    const got = loadSave()
    expect(got.schema).toBe(8)
    expect(got.training.levels).toEqual({ count: 6 })
    expect(got.training.blocks).toEqual([b, { ...b, back: true, called: true }, b])
  })
  it('вид вариантов в начатом занятии: метка 2 читается, старое занятие остаётся без неё', () => {
    const st = fakeStorage()
    vi.stubGlobal('localStorage', st)
    const session = { kind: 'train', id: 'a', startedOn: '2026-12-22', seed: 's', plan: ['count'], block: 0, set: 0, done: 3, correct: 3 }
    const read = (gen?: unknown) => { st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, schema: 7, training: { session: { ...session, gen } } })); return loadSave().training.session }
    expect(read(2)).toMatchObject({ done: 3, gen: 2 })
    for (const bad of [undefined, 1, '2', 7]) expect(read(bad)).not.toHaveProperty('gen')
  })
})
