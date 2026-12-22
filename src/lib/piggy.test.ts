import { describe, expect, it } from 'vitest'
import { addDays } from './dates'
import { CONFIG } from '../config'
import { WORDS_EN } from '../data/words-en'
import {
  SET_SIZE, answer, boxCounts, dayCounts, dirOf, directionOf, doneToday, dueCards, emptyPiggy, guessed, isLearned, learnedCount, makeChoice, nextDueDate, pickNew,
  stageCounts, stageOf, tomorrowCount, unseenOf, wantsChoice, type CardState, type SetId, type PiggyData,
} from './piggy'

const D = '2026-12-10'
const card = (id: string, box: number, due: string, set: CardState['set'] = 'words', seen = 1): CardState => ({ id, set, box, due, seen, last: '2026-12-01' })

describe('коробки Лейтнера', () => {
  it('промежутки 1, 3, 7, 14, 30 дней записаны в CONFIG', () => {
    expect(CONFIG.piggy.intervals).toEqual([1, 3, 7, 14, 30])
    expect(CONFIG.piggy).toMatchObject({ maxNew: 4, maxReview: 30, dayPlan: 24 })
  })

  it('новая карточка («Знакомство», «Запомнил») — коробка 1, вернётся завтра, вспоминать спросим потом', () => {
    expect(answer(undefined, 'w:apple', 'words', true, D)).toEqual({ id: 'w:apple', set: 'words', box: 1, due: '2026-12-11', seen: 1, last: D })
  })

  it('«Вспомнил» поднимает на коробку и ставит промежуток новой коробки', () => {
    const due = (box: number) => answer(card('w:a', box, D), 'w:a', 'words', true, D)
    expect(due(1)).toMatchObject({ box: 2, due: '2026-12-13' })
    expect(due(2)).toMatchObject({ box: 3, due: '2026-12-17' })
    expect(due(3)).toMatchObject({ box: 4, due: '2026-12-24' })
    expect(due(4)).toMatchObject({ box: 5, due: '2027-01-09' })
    // в последней коробке остаётся, снова через 30 дней
    expect(due(5)).toMatchObject({ box: 5, due: '2027-01-09' })
  })

  it('«Не вспомнил» из любой коробки — в первую, повторение завтра; счёт ответов растёт', () => {
    for (const box of [1, 2, 3, 4, 5]) expect(answer(card('w:a', box, D, 'words', 4), 'w:a', 'words', false, D)).toMatchObject({ box: 1, due: '2026-12-11', seen: 5 })
  })

  it('дата считается по строке даты Минска, без часовых поясов (через конец месяца и года)', () => {
    expect(answer(card('w:a', 4, '2026-12-01'), 'w:a', 'words', true, '2026-12-20').due).toBe('2027-01-19')
  })

  it('«выучено» — коробка 30 дней; срыв возвращает в первую и из выученных убирает', () => {
    const c = answer(card('w:a', 4, D), 'w:a', 'words', true, D)
    expect(isLearned(c)).toBe(true)
    expect(isLearned(answer(c, 'w:a', 'words', false, '2027-01-09'))).toBe(false)
    const cards = [card('w:a', 5, D), card('w:b', 4, D), card('c:by', 5, D, 'countries'), card('c:fr', 1, D, 'countries')]
    expect(learnedCount(cards)).toBe(2)
    expect(learnedCount(cards, 'words')).toBe(1)
    expect(learnedCount(cards, 'countries')).toBe(1)
    expect(boxCounts(cards)).toEqual([1, 0, 0, 1, 2])
  })

  it('путь до «выучено»: самый быстрый — 25 дней (1, 3, 7, 14 дней между ответами)', () => {
    let c = answer(undefined, 'w:a', 'words', true, '2026-12-01') // знакомство: коробка 1, завтра
    for (let k = 0; k < 3; k++) { c = answer(c, 'w:a', 'words', true, c.due); expect(isLearned(c)).toBe(false) }
    c = answer(c, 'w:a', 'words', true, c.due)
    expect(isLearned(c)).toBe(true)
    expect(c.last).toBe('2026-12-26')
  })
})

describe('расписание дня', () => {
  const p = (over: Partial<PiggyData> = {}): PiggyData => ({ ...emptyPiggy(), sets: ['words'], ...over })
  const unseen = { words: 100, countries: 100 }

  it('на сегодня попадают карточки, срок которых пришёл; давние — первыми; только выбранные наборы', () => {
    const cards = [card('w:b', 2, '2026-12-09'), card('w:a', 2, '2026-12-08'), card('w:c', 2, '2026-12-11'), card('c:by', 1, '2026-12-01', 'countries')]
    expect(dueCards(cards, ['words'], D).map((c) => c.id)).toEqual(['w:a', 'w:b'])
    expect(dueCards(cards, ['words', 'countries'], D).map((c) => c.id)).toEqual(['c:by', 'w:a', 'w:b'])
    expect(dueCards(cards, [], D)).toEqual([])
  })

  it('сначала повторения, не больше 30; новых до 4, и только пока день не больше 24; остаток честно «до завтра»', () => {
    const many = Array.from({ length: 50 }, (_, i) => card(`w:r${i}`, 2, '2026-12-01'))
    expect(dayCounts(many, p(), D, unseen)).toEqual({ reviews: 30, news: 0, later: 20, newMax: 0 })
    expect(dayCounts([], p(), D, { words: 4, countries: 0 })).toEqual({ reviews: 0, news: 4, later: 0, newMax: 4 })
    expect(dayCounts([], p(), D, { words: 1, countries: 0 })).toMatchObject({ news: 1 }) // набор кончается
    const due = (n: number) => dayCounts(many.slice(0, n), p(), D, unseen)
    expect(due(22)).toMatchObject({ reviews: 22, news: 2, later: 0 })
    expect(due(24)).toMatchObject({ reviews: 24, news: 0, later: 0 })
    expect(due(35)).toMatchObject({ reviews: 30, news: 0, later: 5 }) // «ещё 5 оставим до завтра»
    // уже сделано сегодня: остаток
    expect(dayCounts(many, p({ day: D, revDone: 25 }), D, unseen)).toMatchObject({ reviews: 5, news: 0, later: 45 })
    expect(dayCounts(many, p({ day: D, revDone: 30 }), D, unseen)).toMatchObject({ reviews: 0, news: 0 })
  })

  it('повторный вход в тот же день не даёт ещё четыре новые; сделанные повторения место под новые не освобождают', () => {
    expect(dayCounts([], p({ day: D, newDone: 4 }), D, unseen)).toMatchObject({ reviews: 0, news: 0 })
    expect(dayCounts([], p({ day: D, newDone: 3 }), D, unseen)).toMatchObject({ news: 1 })
    // с утра было 24 повторения, все сделаны: новых сегодня по-прежнему нет
    expect(dayCounts([], p({ day: D, revDone: 24 }), D, unseen)).toMatchObject({ reviews: 0, news: 0 })
    expect(dayCounts([], p({ day: D, revDone: 22, newDone: 1 }), D, unseen)).toMatchObject({ news: 1 })
    expect(dayCounts([], p({ day: '2026-12-09', newDone: 4, revDone: 24 }), D, unseen)).toMatchObject({ news: 4 }) // новый день
  })

  it('после недели перерыва карточки никуда не пропадают: по 30 в день, остальное ждёт', () => {
    let cards = Array.from({ length: 35 }, (_, i) => card(`w:r${i}`, 1, '2026-12-03'))
    const first = dayCounts(cards, p(), D, unseen)
    expect(first).toMatchObject({ reviews: 30, news: 0, later: 5 })
    const today = new Set(dueCards(cards, ['words'], D).slice(0, first.reviews).map((c) => c.id))
    cards = cards.map((c) => (today.has(c.id) ? answer(c, c.id, 'words', true, D) : c))
    expect(dayCounts(cards, p({ day: D, revDone: 30 }), D, unseen)).toMatchObject({ reviews: 0, news: 0, later: 5 })
    expect(dayCounts(cards, p(), '2026-12-11', unseen)).toMatchObject({ reviews: 5, news: 4, later: 0 })
  })

  it('как ответил — записывается: узнал из вариантов, вспомнил сам, после 14 и 30 дней; старое не досочиняем', () => {
    const met = answer(undefined, 'w:a', 'words', true, '2026-12-01')
    expect(stageOf(met)).toBe('met')
    const pick = answer(met, 'w:a', 'words', true, '2026-12-02', 'pick')
    expect(pick).toMatchObject({ box: 2, pick: 1 })
    expect(pick.gap).toBeUndefined() // узнавание — не воспоминание
    expect(stageOf(pick)).toBe('pick')
    const self = answer(pick, 'w:a', 'words', true, '2026-12-05')
    expect(stageOf(self)).toBe('self')
    expect(self).toMatchObject({ self: 1, pick: 1, gap: 3 })
    expect(stageOf(answer({ ...self, last: '2026-12-10' }, 'w:a', 'words', true, '2026-12-24'))).toBe('after14')
    // дошла до коробки «30 дней» — ещё не «вспомнил после 30»
    const box5 = answer({ ...self, box: 4, last: '2026-12-10' }, 'w:a', 'words', true, '2026-12-24')
    expect(isLearned(box5)).toBe(true)
    expect(stageOf(box5)).toBe('after14')
    expect(stageOf(answer(box5, 'w:a', 'words', true, '2027-01-23'))).toBe('after30')
    expect(stageOf(card('w:old', 4, D))).toBe('old')
    expect(stageCounts([met, pick, card('w:old', 4, D)])).toEqual([{ title: 'Познакомился', n: 1 }, { title: 'Узнал из вариантов', n: 1 }, { title: 'Повторял раньше, как именно — не записано', n: 1 }])
  })

  it('«Угадал»: успеха нет, спросим завтра, но коробка прежняя — 1 → 1, 4 → 4, 5 → 5', () => {
    for (const box of [1, 4, 5]) {
      const prev: CardState = { ...card('w:a', box, D), pick: 2, self: 3, gap: 14 }
      const c = answer(prev, 'w:a', 'words', true, D, 'pick')
      expect(c).toMatchObject({ box: Math.min(5, box + 1), pick: 3 })
      const g = guessed(c, prev, D)
      expect(g).toEqual({ ...c, box, due: '2026-12-11', pick: 2, dir: 'rev', again: true }) // показ, повтор и прежние ответы по памяти на месте
      expect(g).toMatchObject({ self: 3, gap: 14, seen: prev.seen + 1 })
    }
    const first = card('w:b', 1, D)
    expect(guessed(answer(first, 'w:b', 'words', true, D, 'pick'), first, D)).not.toHaveProperty('pick')
  })

  it('счётчики дня обнуляются в новый день (по дате Минска)', () => {
    expect(doneToday(p({ day: '2026-12-09', newDone: 10, revDone: 30 }), D)).toEqual({ newDone: 0, revDone: 0, revOk: 0 })
    expect(doneToday(p({ day: D, newDone: 3, revDone: 4, revOk: 2 }), D)).toEqual({ newDone: 3, revDone: 4, revOk: 2 })
  })

  it('новые из двух наборов идут по очереди, виденные пропускаются, не больше нужного', () => {
    const order = { words: ['w:1', 'w:2', 'w:3', 'w:4'], countries: ['c:A', 'c:B'] }
    expect(pickNew(order, new Set(), ['words', 'countries'], 5)).toEqual(['w:1', 'c:A', 'w:2', 'c:B', 'w:3'])
    expect(pickNew(order, new Set(['w:1', 'c:A']), ['words', 'countries'], 10)).toEqual(['w:2', 'c:B', 'w:3', 'w:4'])
    expect(pickNew(order, new Set(), ['countries'], 1)).toEqual(['c:A'])
    expect(pickNew(order, new Set(), [], 5)).toEqual([])
    // выходил после каждой карточки: всё равно два слова и две страны
    const seen: string[] = []
    for (let k = 0; k < 4; k++) seen.push(pickNew(order, new Set(seen), ['words', 'countries'], 4 - k, { words: seen.filter((x) => x.startsWith('w')).length, countries: seen.filter((x) => x.startsWith('c')).length })[0] as string)
    expect(seen).toEqual(['w:1', 'c:A', 'w:2', 'c:B'])
    // набор кончился — остаток из другого
    expect(pickNew({ words: order.words, countries: ['c:A'] }, new Set(), ['words', 'countries'], 4)).toEqual(['w:1', 'c:A', 'w:2', 'w:3'])
  })

  it('«Завтра вернутся N»: карточки со сроком к завтрашнему дню, не больше дневного лимита', () => {
    const cards = [card('w:a', 1, '2026-12-11'), card('w:b', 2, '2026-12-13'), card('w:c', 1, D), card('c:by', 1, '2026-12-11', 'countries')]
    expect(tomorrowCount(cards, ['words'], D)).toBe(2)
    expect(tomorrowCount(cards, ['words', 'countries'], D)).toBe(3)
    expect(tomorrowCount(cards, [], D)).toBe(0)
    expect(tomorrowCount(Array.from({ length: 50 }, (_, i) => card(`w:x${i}`, 1, '2026-12-11')), ['words'], D)).toBe(30)
  })

  it('число не виденных карточек и ближайшее повторение', () => {
    const cards = [card('w:a', 1, '2026-12-12'), card('w:b', 1, '2026-12-11'), card('c:by', 1, '2026-12-10', 'countries')]
    expect(unseenOf(cards)).toEqual({ words: SET_SIZE.words - 2, countries: SET_SIZE.countries - 1 })
    expect(nextDueDate(cards, ['words'], D)).toBe('2026-12-11')
    expect(nextDueDate(cards, ['countries'], D)).toBeNull()
  })

  it('«завтра карточка вернулась»: ответ «Не вспомнил» сегодня — завтра в очереди; «Вспомнил» — через 3 дня', () => {
    const intro = answer(undefined, 'w:a', 'words', true, D)
    expect(dueCards([intro], ['words'], D)).toEqual([])
    expect(dueCards([intro], ['words'], '2026-12-11')).toHaveLength(1)
    const miss = answer(intro, 'w:a', 'words', false, '2026-12-11')
    expect(dueCards([miss], ['words'], '2026-12-11')).toEqual([])
    expect(dueCards([miss], ['words'], '2026-12-12')).toHaveLength(1)
    const hit = answer(intro, 'w:a', 'words', true, '2026-12-11')
    expect(dueCards([hit], ['words'], '2026-12-13')).toEqual([])
    expect(dueCards([hit], ['words'], '2026-12-14')).toHaveLength(1)
  })
})

describe('направление и выбор из 4 вариантов', () => {
  it('направление чередуется: вперёд, назад, вперёд…', () => {
    expect([0, 1, 2, 3].map(directionOf)).toEqual(['fwd', 'rev', 'fwd', 'rev'])
  })

  it('не вспомнил или угадал — завтра тот же вопрос без вариантов; вспомнил — в другую сторону', () => {
    let c = answer(undefined, 'w:a', 'words', true, '2026-12-01')
    expect(dirOf(c)).toBe('rev')
    c = answer(c, 'w:a', 'words', false, '2026-12-02')
    expect([dirOf(c), c.again]).toEqual(['rev', true])
    expect(wantsChoice(c, '2026-12-03', true)).toBe(false)
    c = answer(c, 'w:a', 'words', false, '2026-12-03')
    expect(dirOf(c)).toBe('rev')
    c = answer(c, 'w:a', 'words', true, '2026-12-04')
    expect(dirOf(c)).toBe('fwd')
    expect(c).not.toHaveProperty('again')
    const g = guessed(answer(c, 'w:a', 'words', true, c.due, 'pick'), c, c.due)
    expect([dirOf(g), g.again]).toEqual(['fwd', true])
    expect(dirOf(answer(g, 'w:a', 'words', true, g.due))).toBe('rev')
  })

  it('две недели по одной карточке за вход, все ответы верные: ровно 28 слов и 28 стран', () => {
    const order = { words: Array.from({ length: 100 }, (_, i) => `w:${i}`), countries: Array.from({ length: 100 }, (_, i) => `c:${i}`) }
    let cards: CardState[] = []
    for (let n = 0; n < 14; n++) {
      const day = addDays('2026-12-01', n)
      cards = cards.map((c) => (c.due <= day ? answer(c, c.id, c.set, true, day) : c))
      for (let k = 0; k < 4; k++) {
        const met = (s: SetId) => cards.filter((c) => c.set === s && c.seen === 1 && c.last === day).length
        const id = pickNew(order, new Set(cards.map((c) => c.id)), ['words', 'countries'], 4 - k, { words: met('words'), countries: met('countries') })[0] as string
        cards.push(answer(undefined, id, id.startsWith('w:') ? 'words' : 'countries', true, day))
      }
    }
    expect(['words', 'countries'].map((s) => cards.filter((c) => c.set === s).length)).toEqual([28, 28])
  })

  it('выбор из 4 — только на повторении; примерно каждая четвёртая карточка; одинаково при перезагрузке', () => {
    expect(wantsChoice(undefined, D)).toBe(false)
    expect(wantsChoice(undefined, D, true)).toBe(false)
    expect(wantsChoice(card('w:a', 1, D), D, true)).toBe(true)
    const cards = Array.from({ length: 400 }, (_, i) => card(`w:x${i}`, 2, D))
    const n = cards.filter((c) => wantsChoice(c, D)).length
    expect(n).toBeGreaterThan(60)
    expect(n).toBeLessThan(140)
    expect(cards.map((c) => wantsChoice(c, D))).toEqual(cards.map((c) => wantsChoice(c, D)))
  })

  const pool = WORDS_EN.map(([, ru, pos]) => ({ text: ru, group: pos === 'other' ? 'adv' : pos }))
  const gOf = (pos: string) => (pos === 'other' ? 'adv' : pos)

  it('четыре разных варианта, верный среди них, остальные — чужие того же набора', () => {
    for (const [en, ru, pos] of WORDS_EN.slice(0, 120)) {
      const q = makeChoice(ru, pool, gOf(pos), `s:${en}:${D}`)
      expect(q.options).toHaveLength(4)
      expect(new Set(q.options).size).toBe(4)
      expect(q.options[q.correct]).toBe(ru)
      for (const o of q.options) expect(pool.some((p) => p.text === o)).toBe(true)
    }
  })

  it('одно зерно — один вопрос; разные зёрна — разный порядок', () => {
    const [en, ru, pos] = WORDS_EN.find((w) => w[2] === 'v') as (typeof WORDS_EN)[number]
    const q = makeChoice(ru, pool, gOf(pos), `s:${en}`)
    expect(makeChoice(ru, pool, gOf(pos), `s:${en}`)).toEqual(q)
    const places = new Set(Array.from({ length: 40 }, (_, i) => makeChoice(ru, pool, gOf(pos), `k${i}`).correct))
    expect(places.size).toBeGreaterThan(1)
  })
})
