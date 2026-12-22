// План занятия и слова после подбора: первым идёт взятое задание. План Mindloop 1.3, раздел 1.
import { describe, expect, it } from 'vitest'
import type { FitResult } from './fit'
import { fitNext, fitWords, type Taken } from './fitPlan'
import { FAMILY, POOL } from './tasks'
import { emptyTraining, pickShort } from './training'

const res = (id: string, q: number | null, s = 6, fresh = false): FitResult => ({ base: { id, s, f: s, c: 20, fresh }, runs: [], q })
const took = (id: string, q = 15, s = 6, fresh = false): Taken => ({ id, s, f: s, c: 20, fresh, q })
const t = emptyTraining()

describe('план после подбора', () => {
  it('принято одно: оно первое при любом порядке; пропущенное и прерванное не возвращаем', () => {
    expect(fitNext(['count'], [res('count', 15)], ['count'])).toEqual({ first: 'count', second: null, avoid: [], choice: null })
    for (const tasks of [['blink', 'count'], ['count', 'blink'], ['next', 'count'], ['count', 'next']]) {
      const other = tasks.find((x) => x !== 'count') as string
      for (const list of [[res('count', 15)], [res('count', 15), res(other, null)]]) {
        expect(fitNext(tasks, list, ['count'])).toEqual({ first: 'count', second: null, avoid: [other], choice: null })
      }
    }
  })

  it('второе задание закончил, а уровень прежний или галочка снята: из другой группы — остаётся вторым, из той же — нет', () => {
    expect(fitNext(['blink', 'count'], [res('blink', 6), res('count', 15)], ['count'])).toMatchObject({ first: 'count', second: 'blink' })
    expect(fitNext(['blink', 'count'], [res('blink', 8), res('count', 15)], ['count'])).toMatchObject({ first: 'count', second: 'blink' })
    expect(fitNext(['next', 'count'], [res('next', 6), res('count', 15)], ['count'])).toMatchObject({ first: 'count', second: null, avoid: [] })
  })

  it('приняты оба: разные группы — в порядке выбора, одна группа — выбирает игрок', () => {
    expect(fitNext(['blink', 'count'], [res('blink', 8), res('count', 15)], ['count', 'blink'])).toMatchObject({ first: 'blink', second: 'count', choice: null })
    const two = [res('next', 13), res('count', 15)]
    expect(fitNext(['next', 'count'], two, ['next', 'count'])).toMatchObject({ first: 'next', second: null, choice: ['next', 'count'] })
    expect(fitNext(['next', 'count'], two, ['next', 'count'], 'count')).toMatchObject({ first: 'count', second: null })
    expect(fitNext(['next', 'count'], two, [])).toBeNull()
  })

  it('случайное второе — всегда из другой группы и никогда не пропущенное', () => {
    for (const first of POOL) for (const skipped of POOL) for (let i = 0; i < 20; i++) {
      const plan = pickShort(t, first, () => i / 20, [skipped])
      expect(plan[0]).toBe(first)
      expect(plan).toHaveLength(2)
      expect(FAMILY[plan[1] as string]).not.toBe(FAMILY[first])
      expect(plan[1]).not.toBe(skipped)
    }
  })
})

describe('слова перед стартом', () => {
  const one = fitNext(['count'], [res('count', 15)], ['count'])!
  it('одно, два и второе на обычной сложности', () => {
    expect(fitWords(t, one, [took('count')], null)).toBe('Сначала — «Счёт на лету». Пробуем уровень 15. Твой уровень 6 сохранён.')
    expect(fitWords(t, one, [took('count', 1, 4, true)], null)).toBe('Сначала — «Счёт на лету». Пробуем уровень 1. Обычный старт — 4.')
    expect(fitWords(t, { ...one, second: 'blink' }, [took('count')], null)).toBe('Сначала — «Счёт на лету». Пробуем уровень 15. Твой уровень 6 сохранён. Затем — «Где мигнуло».')
    expect(fitWords(t, { ...one, second: 'blink' }, [took('count'), took('blink', 8)], null)).toBe('Сначала — «Счёт на лету», затем — «Где мигнуло». Твои уровни сохранены.')
    expect(fitWords(t, { ...one, choice: ['count', 'next'] }, [took('count'), took('next', 13)], null)).toContain('Второй уровень сохраним до следующей встречи с заданием.')
  })
  it('есть недосчитанные ответы — не обещаем пробу сразу', () => {
    const w = { ...t, acc: { order: { c: 4, t: 5 } } }
    const n = fitNext(['order'], [res('order', 13)], ['order'])!
    expect(fitWords(w, n, [took('order', 13)], null)).toBe('Сначала — «Повтори порядок». Сначала закончим начатый уровень. Пробу начнём со следующего блока.')
  })
  it('готовый план: задание в нём есть или ждёт следующего занятия', () => {
    expect(fitWords(t, one, [took('count')], ['find', 'count'])).toBe('«Счёт на лету». Пробуем уровень 15. Твой уровень 6 сохранён.')
    expect(fitWords(t, one, [took('count')], ['find', 'blink'])).toBe('Уровень 15 сохраним до следующего занятия со счётом.')
  })
})
