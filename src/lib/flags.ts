// «Флаги»: 10 флагов за раз, страну выбирают из четырёх. Флаги рисует сам телефон (эмодзи).
import { rivals, type Item } from './deck'
import { makeChoice, type ChoiceQuestion } from './piggy'

export const ROUND = 10
/** Флаги, которые почти не отличить на экране: рядом в вариантах им не место. */
const ALIKE = [['ro', 'td'], ['id', 'mc'], ['nl', 'lu'], ['au', 'nz'], ['si', 'sk', 'ru'], ['ie', 'ci'], ['sn', 'ml', 'gn', 'cm'], ['co', 'ec', 've'], ['no', 'is'], ['hn', 'ni', 'sv'], ['sy', 'iq', 'ye', 'eg'], ['in', 'ne'], ['qa', 'bh']]
const low = (i: Item): string => (i.iso ?? '').toLowerCase()
export const alike = (a: Item, b: Item): boolean => ALIKE.some((g) => g.includes(low(a)) && g.includes(low(b)))

export function flagQuestion(it: Item, items: Item[], seed: string): ChoiceQuestion {
  const pool = rivals(it, items).filter((o) => !alike(it, o)).map((o) => ({ text: o.a, ...(o.group ? { group: o.group } : {}) }))
  return makeChoice(it.a, pool, it.group, seed)
}
/** Следующий круг: сначала те, где ошибся в прошлый раз, потом случайные, которых в этот вход ещё не было. */
export function nextRound(items: Item[], seen: Set<string>, missed: Item[], random: () => number = Math.random): Item[] {
  const rest = items.filter((i) => !seen.has(i.id) && !missed.includes(i))
  const pool = rest.length + missed.length >= ROUND ? rest : items.filter((i) => !missed.includes(i))
  const mixed = pool.map((i) => ({ i, k: random() })).sort((a, b) => a.k - b.k).map((x) => x.i)
  return [...missed, ...mixed].slice(0, ROUND)
}
