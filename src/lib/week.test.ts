import { expect, it } from 'vitest'
import type { CapsuleDone } from './capsule'
import type { Miss } from './misses'
import type { DayRecord } from './score'
import { weekSummary } from './week'

const T = '2026-12-21'
const day = (date: string): DayRecord => ({ date, tasks: {}, yesterday: null, memorized: false })
const cap = (openedOn: string, built: number, hinted: number): CapsuleDone => ({ day: openedOn, openedOn, hours: 20, size: 3, forecast: null, built, hinted, missed: 3 - built - hinted, words: [] })
const late = (id: string, date: string): Miss => ({ id, date, from: 'day', level: 5, late: true, picked: null, count: { terms: [1, 2], ops: ['+'], answer: 3, options: [] } })

it('сводка за семь дней: дни, капсулы, вышедшее время; старое не попадает', () => {
  const days = Object.fromEntries(['2026-12-14', '2026-12-15', '2026-12-17', '2026-12-20', T].map((d) => [d, day(d)]))
  const w = weekSummary(days, [cap('2026-12-10', 0, 0), cap('2026-12-16', 2, 1), cap('2026-12-18', 1, 1), cap(T, 3, 0)], [late('a', '2026-12-13'), late('b', '2026-12-18'), late('c', T)], T)
  expect(w.lines).toEqual(['Вызов сыгран 4 дня из 7.', 'Из 9 пар собрал 6, ещё 2 узнал с подсказкой.', 'В сохранённых примерах на счёте время вышло 2 раза.'])
  expect(w.late?.id).toBe('c')
})
it('пустая неделя — без упрёков и лишних строк', () => {
  expect(weekSummary({}, [], [], T)).toEqual({ played: 0, lines: ['На этой неделе вызовов ещё не было.'], late: null })
})
