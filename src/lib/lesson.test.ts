import { describe, expect, it } from 'vitest'
import { emptyLesson, hardLeft, knownFor, lessonOn, metToday, nextStep, tally, type First, type Lesson } from './lesson'
import type { CardState } from './piggy'

const D = '2026-12-22'
/** Пройти урок: на вопрос отвечаем по таблице, на повтор — тоже. Возвращает всё, что было на экране. */
function walk(met: string[], news: string[], first: Record<string, First>, again: Record<string, boolean> = {}, l: Lesson = emptyLesson(D)) {
  const seen: string[] = []
  let w = { met, news, lesson: l, last: null as string | null, rested: met.length, warmed: false }
  for (let k = 0; k < 40; k++) {
    const s = nextStep(w)
    seen.push(s.kind === 'pause' || s.kind === 'sum' ? s.kind : `${s.kind} ${s.id}`)
    if (s.kind === 'sum') return { seen, lesson: w.lesson, met: w.met }
    if (s.kind === 'pause') w = { ...w, rested: w.met.length }
    else if (s.kind === 'intro') w = { ...w, met: [...w.met, s.id], news: w.news.slice(1), last: s.id }
    else if (s.kind === 'ask') w = { ...w, last: s.id, lesson: { ...w.lesson, first: { ...w.lesson.first, [s.id]: first[s.id] ?? 'self' } } }
    else if (s.kind === 'retry') w = { ...w, last: s.id, lesson: { ...w.lesson, again: { ...w.lesson.again, [s.id]: again[s.id] ?? true } } }
    else w = { ...w, last: s.id, warmed: true }
  }
  throw new Error('урок не кончается')
}

describe('ход урока', () => {
  it('четыре новых: две карточки, два вопроса, передышка, ещё две и два', () => {
    expect(walk([], ['a', 'b', 'c', 'd'], {}).seen).toEqual(['intro a', 'intro b', 'ask a', 'ask b', 'pause', 'intro c', 'intro d', 'ask c', 'ask d', 'sum'])
  })
  it('три новых — 2 + 1, одна новая — тоже с вопросом', () => {
    expect(walk([], ['a', 'b', 'c'], {}).seen).toEqual(['intro a', 'intro b', 'ask a', 'ask b', 'pause', 'intro c', 'ask c', 'sum'])
    expect(walk([], ['a'], {}).seen).toEqual(['intro a', 'ask a', 'sum'])
  })
  it('вышел после первой карточки — сначала вторая, потом оба вопроса', () => {
    expect(walk(['a'], ['b', 'c'], {}).seen).toEqual(['intro b', 'ask a', 'ask b', 'pause', 'intro c', 'ask c', 'sum'])
  })
  it('четыре карточки из прошлой версии: сразу четыре вопроса', () => {
    expect(walk(['a', 'b', 'c', 'd'], [], {}).seen).toEqual(['ask a', 'ask b', 'ask c', 'ask d', 'sum'])
  })
  it('трудные — ещё раз после другой карточки; трудная последней — через разминку, одну', () => {
    expect(walk([], ['a', 'b'], { a: 'miss' }).seen).toEqual(['intro a', 'intro b', 'ask a', 'ask b', 'retry a', 'sum'])
    expect(walk([], ['a', 'b'], { b: 'guess' }).seen).toEqual(['intro a', 'intro b', 'ask a', 'ask b', 'warm a', 'retry b', 'sum'])
    expect(walk([], ['a'], { a: 'miss' }).seen).toEqual(['intro a', 'ask a', 'sum']) // другой карточки нет — предложим позже
  })
  it('самое длинное: 4 вопроса, 4 повтора и не больше одной разминки; второй промах заканчивает попытку', () => {
    const all = { a: 'miss', b: 'miss', c: 'guess', d: 'miss' } as const
    const { seen, lesson, met } = walk(['a', 'b', 'c', 'd'], [], all, { a: false, b: false, c: false, d: false })
    expect(seen.filter((x) => x.startsWith('ask'))).toHaveLength(4)
    expect(seen.filter((x) => x.startsWith('retry'))).toHaveLength(4)
    expect(seen.filter((x) => x.startsWith('warm')).length).toBeLessThanOrEqual(1)
    for (let i = 1; i < seen.length; i++) expect(seen[i]?.split(' ')[1] ?? i).not.toBe(seen[i - 1]?.split(' ')[1]) // тот же вопрос подряд не бывает
    expect(hardLeft(met, lesson)).toHaveLength(4)
  })
})

describe('итог урока', () => {
  it('сам, из вариантов, угадал, ошибся: 1 из 4 сам, 1 с подсказкой, 2 трудные; повтор первый результат не меняет', () => {
    const { lesson, met } = walk(['a', 'b', 'c', 'd'], [], { a: 'self', b: 'pick', c: 'guess', d: 'miss' })
    expect(tally(met, lesson)).toEqual({ met: 4, asked: 4, self: 1, pick: 1, hard: 2, again: 2 })
    expect(hardLeft(met, lesson)).toEqual([])
  })
  it('проверил часть — остальное не ошибки', () => {
    expect(tally(['a', 'b', 'c'], { ...emptyLesson(D), first: { a: 'self' } })).toMatchObject({ met: 3, asked: 1, self: 1, hard: 0 })
  })
  it('вчерашний черновик не считается', () => {
    expect(lessonOn({ ...emptyLesson('2026-12-21'), first: { a: 'self' } }, D)).toEqual(emptyLesson(D))
  })
})

it('с кем познакомился сегодня — по самим карточкам; для тренировки без зачёта — остальные, трудные первыми', () => {
  const c = (id: string, over: Partial<CardState>): CardState => ({ id, set: id.startsWith('w') ? 'words' : 'countries', box: 1, due: '2026-12-23', seen: 1, last: D, ...over })
  const cards = [c('w:a', {}), c('c:b', {}), c('w:old', { seen: 3, last: '2026-12-20' }), c('w:hard', { seen: 2, again: true }), c('w:ok', { seen: 2 }), c('w:y', { last: '2026-12-21' })]
  expect(metToday(cards, D).map((x) => x.id)).toEqual(['w:a', 'c:b'])
  expect(metToday(cards, D, ['countries']).map((x) => x.id)).toEqual(['c:b'])
  expect(knownFor(cards, ['words'], D).map((x) => x.id)).toEqual(['w:hard', 'w:ok', 'w:y', 'w:old'])
})
