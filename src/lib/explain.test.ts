import { describe, expect, it } from 'vitest'
import { genCount, type CountProblem } from './daily'
import { exprOf, nextKind, similarCount, similarNext, onlyTens, solveCount, type Sum } from './explain'
import { addTo, missToReview, MISSES_KEPT, type Miss } from './misses'
import { genNext } from './next'

const sum = (terms: number[], ops: string): Sum => ({ terms, ops: [...ops].map((o) => (o === '-' ? '−' : '+')), answer: terms.slice(1).reduce((a, t, i) => (ops[i] === '-' ? a - t : a + t), terms[0] as number) })
/** Посчитать «37 + 8 − 5» по записи. */
const calc = (s: string): number => { const t = s.trim().split(' '); let r = Number(t[0]); for (let i = 1; i < t.length; i += 2) r += (t[i] === '−' ? -1 : 1) * Number(t[i + 1]); return r }
/** Все промежуточные числа записи «42 − 21 + 7», вместе с первым и последним. */
const values = (s: string): number[] => { const t = s.trim().split(' '); const out = [Number(t[0])]; for (let i = 1; i < t.length; i += 2) out.push((out[out.length - 1] as number) + (t[i] === '−' ? -1 : 1) * Number(t[i + 1])); return out }

describe('разбор примера на счёт', () => {
  it('приёмы: два действия вместе, круглое число, округлить, дойти до десятка, десятки и единицы', () => {
    expect(solveCount(sum([37, 8, 5], '+-'))).toEqual({ trick: 'net', lines: ['+8 и −5 вместе — это +3.', '37 + 3 = 40'], short: '37 + 8 − 5 проще решить как 37 + 3' })
    expect(solveCount(sum([12, 9, 9], '+-')).lines[0]).toBe('+9 и −9 вместе — это 0, их можно не считать.')
    expect(solveCount(sum([14, 23, 7], '++'))).toMatchObject({ trick: 'tens', short: '14 + 23 + 7 проще решить как 14 + 30' })
    expect(solveCount(sum([19, 21, 30], '+-'))).toEqual({ trick: 'tens', lines: ['19 + 21 = 40', '40 − 30 = 10'], short: 'В 19 + 21 − 30 сначала удобно посчитать 19 + 21 = 40' })
    expect(solveCount(sum([14, 23, 6], '++')).lines).toEqual(['14 + 6 = 20', '20 + 23 = 43'])
    expect(solveCount(sum([46, 19], '+'))).toEqual({ trick: 'near', lines: ['46 + 20 = 66', '66 − 1 = 65'], short: '46 + 19 проще решить как 46 + 20 − 1' })
    expect(solveCount(sum([46, 19], '-')).lines).toEqual(['46 − 20 = 26', '26 + 1 = 27'])
    expect(solveCount(sum([37, 6], '+'))).toMatchObject({ trick: 'cross', lines: ['37 + 3 = 40', '40 + 3 = 43'] })
    expect(solveCount(sum([42, 7], '-'))).toMatchObject({ trick: 'cross', lines: ['42 − 2 = 40', '40 − 5 = 35'] })
    expect(solveCount(sum([46, 32], '+'))).toMatchObject({ trick: 'split', lines: ['46 + 30 = 76', '76 + 2 = 78'] })
    expect(solveCount(sum([5, 3], '+'))).toMatchObject({ trick: 'steps', lines: ['5 + 3 = 8'] })
  })

  it('на всех уровнях каждое равенство верное, последнее приводит к ответу, упрощённая запись равна исходной', () => {
    for (let L = 1; L <= 20; L++) for (const p of genCount(`проверка${L}`, L, 200).problems) {
      const s = solveCount(p)
      const eqs = s.lines.filter((l) => l.includes('='))
      for (const l of eqs) { const [a, b] = l.split('=') as [string, string]; expect(calc(a), l).toBe(Number(b)) }
      if (eqs.length) expect(Number((eqs[eqs.length - 1] as string).split('=')[1]), exprOf(p)).toBe(p.answer)
      const [was, now] = s.short.split(' проще решить как ')
      if (now) expect(calc(now), s.short).toBe(calc((was as string).replace(/^В .*: /, '')))
    }
  })

  it('простое не усложняем: прямой счёт, если он не длиннее', () => {
    expect(solveCount(sum([8, 8], '-'))).toEqual({ trick: 'steps', lines: ['Вычитаем столько же, сколько было.', '8 − 8 = 0'], short: '8 − 8 = 0: вычитаем столько же, сколько было' })
    expect(solveCount(sum([24, 22, 12, 14], '-+-')).lines).toEqual(['24 − 22 = 2', '2 + 12 = 14', '14 − 14 = 0'])
    expect(solveCount(sum([55, 32, 37, 45], '+-+')).lines).toEqual(['55 + 32 = 87', '87 − 37 = 50', '50 + 45 = 95'])
    expect(solveCount(sum([91, 8], '+')).lines).toEqual(['91 + 8 = 99'])
    expect(solveCount(sum([41, 59], '+')).lines).toEqual(['41 + 50 = 91', '91 + 9 = 100'])
  })

  it('по пути нет чисел меньше нуля, а за сотню выходим, только если прямой счёт тоже выходит', () => {
    let minus = 0, over = 0, wrong = 0
    const bad: string[] = []
    for (let k = 0; k < 250; k++) for (let L = 1; L <= 20; L++) for (const p of genCount(`ml13-${k}`, L, 10).problems) {
      const s = solveCount(p)
      const path = s.lines.filter((l) => l.includes('=')).flatMap((l) => values(l.split('=')[0] as string))
      const plain = Math.max(...values(exprOf(p)))
      const neg = path.some((v) => v < 0), far = plain <= 100 && path.some((v) => v > 100)
      if (neg) minus++
      if (far) over++
      if (path.length && path[path.length - 1] !== p.answer) wrong++
      if ((neg || far) && bad.length < 5) bad.push(`${exprOf(p)} → ${s.lines.join(' | ')}`)
    }
    expect({ minus, over, wrong, bad }).toEqual({ minus: 0, over: 0, wrong: 0, bad: [] })
  }, 60_000)

  it('похожие примеры: три разных новых на тот же приём, верный ответ среди вариантов', () => {
    for (let L = 1; L <= 20; L++) for (const p of genCount(`исходный${L}`, L, 12).problems) {
      const list = similarCount(p, L, `s${L}`)
      expect(list).toHaveLength(3)
      expect(new Set([p, ...list].map(exprOf)).size).toBe(4)
      for (const q of list) { expect(q.options).toContain(q.answer); expect(calc(exprOf(q))).toBe(q.answer) }
      expect(list.filter((q) => solveCount(q).trick === solveCount(p).trick).length, `${exprOf(p)} уровень ${L}`).toBeGreaterThanOrEqual(2)
    }
  })

  it('ошибка только в десятках', () => {
    expect(onlyTens(28, 38)).toBe(true)
    expect(onlyTens(28, 8)).toBe(true)
    expect(onlyTens(28, 28)).toBe(false)
    expect(onlyTens(28, 29)).toBe(false)
    expect(solveCount({ terms: [42, 21, 68, 61], ops: ['−', '+', '−'], answer: 28 }).lines).toEqual(['+68 и −61 вместе — это +7.', '42 − 21 + 7 = 28'])
  })

  it('похожие ряды — того же вида и другие', () => {
    for (const L of [1, 6, 8, 13, 14, 20]) for (const it2 of genNext(`ряд${L}`, L, 9).items) {
      const list = similarNext(it2, L, 'x')
      expect(list).toHaveLength(3)
      for (const q of list) { expect(nextKind(q)).toBe(nextKind(it2)); expect(q.shown).not.toEqual(it2.shown) }
    }
  })
})

describe('какую ошибку разобрать', () => {
  const miss = (id: string, date: string, p: Sum, over: Partial<Miss> = {}): Miss => ({ id, date, from: 'day', level: 5, late: false, picked: '1', count: { ...p, options: [] } as CountProblem, ...over })
  const cross = sum([37, 6], '+'), near = sum([46, 19], '+')
  it('самая частая, из неё последняя; разобранные и давние не предлагаем', () => {
    const list = [miss('a', '2026-12-21', cross), miss('b', '2026-12-21', near), miss('c', '2026-12-21', sum([28, 5], '+')), miss('d', '2026-12-21', near, { from: 'train' })]
    expect(missToReview(list, '2026-12-21', 1, 'day')?.id).toBe('c')
    expect(missToReview(list, '2026-12-21', 1, 'train')?.id).toBe('d')
    expect(missToReview(list.map((m) => ({ ...m, done: true })), '2026-12-21')).toBeNull()
    expect(missToReview(list, '2026-12-22')).toBeNull()
    expect(missToReview(list, '2026-12-27', 7)?.id).toBe('d')
    expect(missToReview(list, '2026-12-28', 7)).toBeNull()
  })
  it('храним последние 40', () => {
    let l: Miss[] = []
    for (let i = 0; i < 60; i++) l = addTo(l, miss(`m${i}`, '2026-12-21', cross))
    expect(l).toHaveLength(MISSES_KEPT)
    expect(l[0]?.id).toBe('m20')
  })
})
