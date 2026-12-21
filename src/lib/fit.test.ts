import { describe, expect, it } from 'vitest'
import { FIT_MAX, atTop, firstLevel, fitBase, heldChange, makeSeries, runsText, secondLevel, seriesOf, seriesSize, suggest, type FitBase } from './fit'
import { genNext } from './next'
import { genOrder } from './order'
import { genShift } from './shift'
import { POOL } from './tasks'
import { emptyTraining } from './training'
import type { TrainingData } from './trainTypes'

const at = (id: string, level: number | null): FitBase => fitBase({ ...emptyTraining(), levels: level === null ? {} : { [id]: level } }, id)
const LEVELS = [null, ...Array.from({ length: 20 }, (_, i) => i + 1)]

describe('«Подобрать уровень»: расчёт', () => {
  it('пример из плана: 6 и 6 → 15 и 8, плохая проба не понижает, новичку — спокойный старт', () => {
    const c = at('count', 6)
    expect([firstLevel(c), secondLevel(c, 0), suggest(c, 0, 0)]).toEqual([8, 15, 15])
    const b = at('blink', 6)
    expect([firstLevel(b), secondLevel(b, 1), suggest(b, 1, 0)]).toEqual([8, 8, 8])
    expect([secondLevel(c, 2), suggest(c, 2, 3)]).toEqual([6, 6])
    const n = at('count', null)
    expect([firstLevel(n), secondLevel(n, 2), suggest(n, 2, 3)]).toEqual([8, 4, 1])
    expect(suggest(n, 0, 0)).toBe(15) // новичок, у которого всё верно, начнёт сразу с 15
  })

  it('все сочетания: целое, в пределах 1–20 и не ниже сохранённого уровня', () => {
    let n = 0
    for (const id of POOL) for (const s of LEVELS) {
      const b = at(id, s)
      const size1 = seriesSize(id, firstLevel(b))
      for (let m1 = 0; m1 <= size1; m1++) {
        const top2 = seriesOf(id) === 1 ? 0 : seriesSize(id, secondLevel(b, m1))
        for (let m2 = 0; m2 <= top2; m2++) for (const held of id === 'shift' ? [true, false] : [true]) {
          const q = suggest(b, m1, m2, held)
          expect(Number.isInteger(q) && q >= 1 && q <= 20, `${id} ${s} ${m1} ${m2}`).toBe(true)
          if (s !== null) expect(q).toBeGreaterThanOrEqual(s)
          if (s !== null) expect(q).toBeLessThanOrEqual(Math.max(b.c, s))
          n++
        }
      }
    }
    expect(n).toBeGreaterThan(4000)
  })

  it('меньше ошибок — рекомендация не ниже', () => {
    for (const id of ['count', 'blink', 'find', 'next', 'shift', 'order']) for (const s of LEVELS) {
      const b = at(id, s)
      const k = seriesSize(id, firstLevel(b))
      for (let m1 = 0; m1 <= k; m1++) for (let m2 = 1; m2 <= k; m2++) expect(suggest(b, m1, m2), `${id} ${s} ${m1}/${m2}`).toBeLessThanOrEqual(suggest(b, m1, m2 - 1))
    }
  })

  it('новое задание — только без уровня, истории и накопленных ответов; записанная четвёрка — уже не новичок', () => {
    const t = emptyTraining()
    expect(fitBase(t, 'count')).toMatchObject({ s: 4, f: 1, fresh: true })
    expect(fitBase({ ...t, levels: { count: 4 } }, 'count')).toMatchObject({ s: 4, f: 4, fresh: false })
    expect(fitBase({ ...t, acc: { count: { c: 3, t: 5 } } }, 'count')).toMatchObject({ f: 4, fresh: false })
    expect(fitBase({ ...t, blocks: [{ date: '2026-12-01', task: 'count', level: 4, correct: 5, total: 5 }] }, 'count')).toMatchObject({ f: 4, fresh: false })
  })

  it('потолок: 20, у «Что дальше» 14, у «Дворца» 19 — выше предлагать нечего', () => {
    expect(atTop(at('count', 19))).toBe(false)
    expect(atTop(at('count', 20))).toBe(true)
    expect(atTop(at('next', 13))).toBe(false)
    expect(atTop(at('next', 14))).toBe(true)
    expect(suggest(at('next', 13), 0, 0)).toBe(14)
    expect(suggest(at('next', 17), 0, 0)).toBe(17)
    expect(atTop(at('palace', 18))).toBe(false)
    expect(atTop(at('palace', 19))).toBe(true)
    expect(firstLevel(at('count', 13))).toBe(15)
  })

  it('«Дворец»: следующая длина маршрута; первый старт — семь мест', () => {
    expect([1, 7, 8, 11, 12, 14, 15, 18].map((s) => firstLevel(at('palace', s)))).toEqual([8, 8, 12, 12, 15, 15, 19, 19])
    const n = at('palace', null)
    expect([0, 1, 2, 3].map((m) => suggest(n, m))).toEqual([8, 4, 4, 1])
    expect([0, 1, 5].map((m) => suggest(at('palace', 6), m))).toEqual([8, 6, 6])
    expect([0, 1].map((m) => suggest(at('palace', 8), m))).toEqual([12, 8])
    expect(seriesSize('palace', 8)).toBe(7)
    expect(seriesSize('palace', 19)).toBe(10)
  })

  it('«Повтори порядок»: в каждой паре сложнее четвёртого уровня есть ряд с конца', () => {
    const b = at('order', 6)
    expect([suggest(b, 0, 0), suggest(b, 0, 1), suggest(b, 0, 2), suggest(b, 1, 1), suggest(b, 2, 0)]).toEqual([13, 8, 6, 6, 6])
    for (const L of [5, 8, 13, 20]) {
      const s = makeSeries('order', L, 'a')!
      expect(genOrder(s.seed, L, 2).rounds.map((r) => r.reverse)).toEqual([false, true])
    }
  })

  it('«Смена правил»: без верного ответа сразу после смены выше не поднимаем', () => {
    const b = at('shift', 6)
    expect(suggest(b, 1, 1, true)).toBeGreaterThan(5)
    expect(suggest(b, 0, 0, false)).toBe(6)
    const s = makeSeries('shift', 15, 'a')!
    const cards = genShift(s.seed, 15, 8).cards
    const change = cards.map((c, i) => i > 0 && cards[i - 1]!.rule !== c.rule)
    expect(change.some(Boolean)).toBe(true)
    expect(heldChange(s, change.map((x) => !x))).toBe(false)
    expect(heldChange(s, change.map((x) => x))).toBe(true)
  })

  it('примеры серии: без повторов внутри и с прошлой серией; в счёте есть вычитание, в «Что дальше» — фигуры', () => {
    for (let i = 0; i < 40; i++) for (const id of ['count', 'find', 'next', 'order', 'shift', 'blink']) {
      const a = makeSeries(id, 8, `s${i}`)!
      expect(a, id).not.toBeNull()
      const b = makeSeries(id, 8, `t${i}`, a.keys)!
      expect(new Set([...a.keys, ...b.keys]).size).toBe(a.keys.length + b.keys.length)
      if (id === 'count') expect(a.keys.some((k) => k.includes('−')) && b.keys.some((k) => k.includes('−'))).toBe(true)
      if (id === 'next') expect(genNext(a.seed, 8, 4).items.some((x) => x.kind !== 'num')).toBe(true)
    }
    expect(makeSeries('count', 1, 'x', [], 0)).toBeNull() // не собралось — игрок не виноват, предлагаем повторить
  })

  it('объяснение показывает только сыгранное: обе серии, если предлагаем уровень между ними', () => {
    const base = at('count', 6)
    expect(runsText({ base, runs: [{ level: 8, ok: 4, n: 4 }, { level: 15, ok: 4, n: 4 }], q: 15 })).toBe('На уровне 15 верно 4 из 4.')
    expect(runsText({ base, runs: [{ level: 8, ok: 4, n: 4 }, { level: 15, ok: 3, n: 4 }], q: 11 })).toBe('На уровне 8 верно 4 из 4, на уровне 15 — 3 из 4.')
    expect(runsText({ base, runs: [{ level: 8, ok: 3, n: 4 }, { level: 8, ok: 4, n: 4 }], q: 8 })).toBe('На уровне 8 верно 7 из 8.')
    expect(FIT_MAX).toBe(2)
  })

  it('подбор ничего не меняет в тренировке', () => {
    const t: TrainingData = { ...emptyTraining(), levels: { count: 6 }, acc: { count: { c: 4, t: 5 } } }
    const was = JSON.stringify(t)
    suggest(fitBase(t, 'count'), 0, 0)
    makeSeries('count', 15, 'a')
    expect(JSON.stringify(t)).toBe(was)
  })
})
