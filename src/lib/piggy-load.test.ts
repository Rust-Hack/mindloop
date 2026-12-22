// Нагрузка «Копилки» на 90 дней вперёд: оба набора, каждый день сделано всё, что игра предложила, повторение удаётся в 85% случаев.
// Это модель очереди, а не предсказание про живых людей. Условия — как в разборе от 21.12.2026.
import { beforeAll, describe, expect, it } from 'vitest'
import { CONFIG } from '../config'
import { mulberry32 } from './daily'
import { addDays } from './dates'
import { loadDeck } from './deck'
import { SET_IDS, answer, dayCounts, dueCards, emptyPiggy, guessed, newLimit, pickNew, setOfId, unseenOf, type CardState, type SetId } from './piggy'

const START = '2026-12-01'
let order: Record<SetId, string[]>
beforeAll(async () => { const [w, c] = await Promise.all([loadDeck('words'), loadDeck('countries')]); order = { words: w.order, countries: c.order } })

/** `guess` — какая доля верных ответов кончается кнопкой «Угадал»: коробка прежняя, спросим завтра.
 *  `limit` — сколько новых дать, если на начало дня назначено столько повторений; null — как в игре. */
function run(rng: () => number, share: number, days: number, limit: ((due: number) => number) | null, guess = 0) {
  const cards = new Map<string, CardState>()
  const rests: number[] = []
  const dues: number[] = []
  for (let d = 0; d < days; d++) {
    const date = addDays(START, d)
    const list = [...cards.values()]
    const due = dueCards(list, SET_IDS, date)
    const day = dayCounts(list, { ...emptyPiggy(), sets: SET_IDS }, date, unseenOf(list))
    const news = limit ? limit(due.length) : day.news
    dues.push(due.length)
    rests.push(due.length - Math.min(due.length, CONFIG.piggy.maxReview))
    for (const c of due.slice(0, day.reviews)) {
      const ok = rng() < share
      const next = answer(c, c.id, c.set, ok, date, guess ? 'pick' : undefined)
      cards.set(c.id, ok && guess && rng() < guess ? guessed(next, c, date) : next)
    }
    for (const id of pickNew(order, new Set(cards.keys()), SET_IDS, news)) cards.set(id, answer(undefined, id, setOfId(id) as SetId, true, date))
  }
  return { opened: cards.size, maxRest: Math.max(...rests), lastRest: rests[rests.length - 1] as number, dues }
}
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); const m = s.length / 2; return s.length % 2 ? (s[Math.floor(m)] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2 }
function mode(limit: ((due: number) => number) | null, guess = 0) {
  const runs = Array.from({ length: 50 }, (_, i) => run(mulberry32(i + 1), 0.85, 90, limit, guess))
  return { opened: median(runs.map((r) => r.opened)), maxRest: median(runs.map((r) => r.maxRest)), lastRest: median(runs.map((r) => r.lastRest)), worst: Math.max(...runs.map((r) => r.maxRest)) }
}

describe('Копилка: нагрузка на 90 дней', { timeout: 30_000 }, () => { // тяжёлый расчёт: на занятом маке 5 секунд не хватает
  it('почему не 10 новых: даже без ошибок на 26-й день приходит срок сразу 40 карточек при лимите 30', () => {
    const { dues } = run(() => 0, 0.85, 26, () => 10)
    expect(dues[25]).toBe(40)
    expect(Math.max(...dues.slice(0, 25))).toBeLessThanOrEqual(30)
  })

  it('10 новых и 4 новых без оглядки на очередь копят долг', () => {
    expect(mode(() => 10)).toMatchObject({ opened: 504, maxRest: 252.5, lastRest: 100.5 })
    expect(mode(() => 4)).toMatchObject({ opened: 360, maxRest: 18, lastRest: 16 })
  })

  it('как в игре: до 4 новых с поправкой на очередь — долг не копится', () => {
    const m = mode(null)
    expect(m).toMatchObject({ opened: 273, maxRest: 0, lastRest: 0 })
    expect(m.worst).toBeLessThanOrEqual(7)
  })

  it('«Угадал» с прежней коробкой: чаще угадывает — меньше новых, но долг всё равно не копится', () => {
    const [none, some, half] = [mode(null), mode(null, 0.2), mode(null, 0.5)]
    expect(some.opened).toBeLessThan(none.opened)
    expect(half.opened).toBeLessThan(some.opened)
    for (const m of [some, half]) { expect(m.lastRest).toBe(0); expect(m.worst).toBeLessThanOrEqual(12) }
  })

  it('план дня: повторы первыми, новых — сколько осталось до 24', () => {
    expect([0, 20, 21, 22, 23, 24, 40].map(newLimit)).toEqual([4, 4, 3, 2, 1, 0, 0])
  })
})
