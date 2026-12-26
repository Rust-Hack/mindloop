import { beforeAll, expect, it } from 'vitest'
import { loadDeck, type Item } from './deck'
import { alike, flagQuestion, nextRound, ROUND } from './flags'

let items: Item[] = []
beforeAll(async () => { items = (await loadDeck('countries')).items })

it('у каждого флага четыре разных варианта, верный среди них, похожих флагов рядом нет', () => {
  for (const it of items) {
    const q = flagQuestion(it, items, `x:${it.id}`)
    expect(new Set(q.options).size).toBe(4)
    expect(q.options[q.correct]).toBe(it.a)
    for (const o of q.options) { const other = items.find((x) => x.a === o) as Item; if (other !== it) expect(alike(it, other)).toBe(false) }
  }
})
it('похожие пары найдены по кодам из набора', () => {
  const by = (iso: string) => items.find((i) => i.iso?.toLowerCase() === iso) as Item
  expect(alike(by('ro'), by('td'))).toBe(true)
  expect(alike(by('ro'), by('fr'))).toBe(false)
})
it('круг: 10 разных, ошибки прошлого круга — первыми, виденные не повторяются, пока есть новые', () => {
  const seen = new Set<string>()
  const a = nextRound(items, seen, [])
  expect(new Set(a.map((i) => i.id)).size).toBe(ROUND)
  for (const i of a) seen.add(i.id)
  const b = nextRound(items, seen, a.slice(0, 2))
  expect(b.slice(0, 2)).toEqual(a.slice(0, 2))
  expect(b.slice(2).some((i) => seen.has(i.id))).toBe(false)
  expect(nextRound(items, new Set(items.map((i) => i.id)), [])).toHaveLength(ROUND)
})
