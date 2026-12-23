import { describe, expect, it } from 'vitest'
import { glyphName } from './glyphs'
import { explainNext, genNext, stepsFor } from './next'
import { forwardLength, genOrder, isReverse, reverseLength } from './order'
import { PLACES, genPalace, palaceLength } from './palace'
import { genShift, shiftInterval, shiftSeconds } from './shift'
import { mulberry32 } from './daily'

describe('«Смена правил»', () => {
  it('один и тот же зерно и уровень дают один и тот же набор', () => {
    expect(genShift('a', 5, 20)).toEqual(genShift('a', 5, 20))
    expect(genShift('a', 5, 20)).not.toEqual(genShift('b', 5, 20))
  })
  it('верный образец определён правилом, а второй образец неверен', () => {
    for (let L = 1; L <= 20; L += 3) {
      for (const c of genShift(`s${L}`, L, 20).cards) {
        const [cs, cc] = c.card.split('-')
        const side = (g: string) => { const [s, k] = g.split('-'); return c.rule === 'shape' ? s === cs : k === cc }
        const right = c.answer === 'left' ? c.left : c.right
        const wrong = c.answer === 'left' ? c.right : c.left
        expect(side(right)).toBe(true)
        expect(side(wrong)).toBe(false)
      }
    }
  })
  it('правило сменяется ровно раз в interval карточек и чаще на высоких уровнях', () => {
    const set = genShift('z', 10, 20)
    for (let i = 1; i < 20; i++) expect(set.cards[i]!.rule !== set.cards[i - 1]!.rule).toBe(i % set.interval === 0)
    expect(shiftInterval(20)).toBeLessThan(shiftInterval(1))
    expect(shiftSeconds(20)).toBeLessThan(shiftSeconds(1))
    expect(shiftInterval(1)).toBeLessThanOrEqual(6)
  })
})

describe('«Что дальше»', () => {
  it('ответ среди вариантов, варианты разные, правило выполняется', () => {
    for (let L = 1; L <= 20; L++) {
      const set = genNext(`n${L}`, L, 12)
      for (const it of set.items) {
        expect(it.options).toContain(it.answer)
        expect(new Set(it.options).size).toBe(it.options.length)
        expect(it.options.length).toBe(4)
        if (it.kind === 'num') {
          const seq = [...it.shown, it.answer].map(Number)
          expect(seq.every((n) => n >= 0)).toBe(true)
          const d = seq.slice(1).map((v, i) => v - (seq[i] as number))
          const period = it.steps!.length
          for (let i = period; i < d.length; i++) expect(d[i]).toBe(d[i - period])
        }
      }
    }
  })
  it('объяснение после ошибки — словами, а не «3/-1»', () => {
    const num = explainNext({ kind: 'num', shown: ['4', '7', '6', '9', '8'], options: [], answer: '11', steps: [3, -1] })
    expect(num).toEqual(['Чередуются +3 и −1.', 'После 8 шаг +3: получается 11.'])
    expect(explainNext({ kind: 'num', shown: ['20', '16', '12', '8'], options: [], answer: '4', steps: [-4] })).toEqual(['Каждый раз −4.', 'После 8 шаг −4: получается 4.'])
    const fig = explainNext({ kind: 'glyph', shown: ['star-red', 'circle-blue', 'star-red', 'circle-blue'], options: [], answer: 'star-red', shapes: ['star', 'circle'], colors: ['red', 'blue'] })
    expect(fig[0]).toMatch(/^Форма по кругу: /)
    expect(fig[1]).toMatch(/^Цвет по своему кругу: /)
    for (let L = 1; L <= 20; L++) for (const it of genNext(`e${L}`, L, 9).items) {
      const t = explainNext(it).join(' ')
      expect(t).not.toMatch(/undefined|NaN|\d\/|-\d/)
      if (it.kind === 'num') expect(t).toContain(`получается ${it.answer}.`)
    }
  })
  it('на высоких уровнях правила сложнее: шагов больше', () => {
    const r = mulberry32(1)
    expect(stepsFor(3, r)).toHaveLength(1)
    expect(stepsFor(10, r)).toHaveLength(2)
    expect(stepsFor(17, r)).toHaveLength(3)
  })
  it('есть ряды из фигур, и у ответа есть подпись', () => {
    const set = genNext('g', 12, 9)
    expect(set.items.some((i) => i.kind === 'glyph')).toBe(true)
    for (const it of set.items) if (it.kind === 'glyph') expect(glyphName(it.answer)).toBeTruthy()
  })
})

describe('«Повтори порядок»', () => {
  it('длина растёт с уровнем; в обратном порядке на 2 короче; ожидаемое нажатие согласовано', () => {
    expect(forwardLength(1)).toBe(3)
    expect(forwardLength(10)).toBe(6)
    expect(forwardLength(20)).toBe(9)
    expect(reverseLength(10)).toBe(4)
    expect(reverseLength(20)).toBe(7)
    expect(isReverse(2, 1)).toBe(false)
    expect(isReverse(10, 1)).toBe(true)
    for (const L of [1, 10, 20]) for (const r of genOrder('o', L, 6).rounds) {
      expect(new Set(r.seq).size).toBe(r.seq.length)
      expect(r.expect).toEqual(r.reverse ? [...r.seq].reverse() : r.seq)
      expect(r.seq.length).toBe(r.reverse ? reverseLength(L) : forwardLength(L))
    }
  })
})

describe('«Дворец»', () => {
  it('место маршрута не бывает предметом: «дверь» у двери путает', () => {
    for (let k = 0; k < 300; k++) for (const q of genPalace(`p${k}`, 20).questions) expect(PLACES.filter((x) => q.options.includes(x))).toEqual([])
  })
  it('длина маршрута 5 / 7 / 10, предметы разные, верный ответ среди вариантов', () => {
    expect(palaceLength(1)).toBe(5)
    expect(palaceLength(10)).toBe(7)
    expect(palaceLength(20)).toBe(10)
    for (const L of [1, 10, 20]) {
      const p = genPalace('p', L)
      expect(p.places).toEqual(PLACES.slice(0, palaceLength(L)))
      expect(new Set(p.items).size).toBe(p.items.length)
      p.questions.forEach((q, i) => {
        expect(q.answer).toBe(p.items[i])
        expect(q.options).toContain(q.answer)
        expect(new Set(q.options).size).toBe(4)
      })
    }
  })
})
