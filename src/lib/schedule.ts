// Дни тренировок и сроки контрольного замера. Чистые функции: проверяются Vitest.
import { addDays, daysBetween, weekdayNumber, weekStart } from './dates'
import type { ProbeRecord } from './trainTypes'

export const DEFAULT_DAYS = [1, 3, 6] // пн, ср, сб
export const PROBE_EVERY_DAYS = 28 // раз в 4 недели
export const DAY_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']
const IN_DAY = ['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу']

export const isTrainingDay = (days: number[], date: string): boolean => days.includes(weekdayNumber(date))

/** Ближайший день тренировки после даты (не включая её); null, если дни не выбраны. */
export function nextTrainingDate(days: number[], date: string): string | null {
  for (let i = 1; i <= 7; i++) if (days.includes(weekdayNumber(addDays(date, i)))) return addDays(date, i)
  return null
}

/** Главная строка карточки «Тренировка». */
export function whenText(days: number[], date: string, doneToday: boolean): string {
  if (days.length === 0) return 'Дни не выбраны: тренироваться можно в любой день'
  const next = nextTrainingDate(days, date)
  const nextWord = next ? IN_DAY[weekdayNumber(next)] : ''
  if (doneToday) return `Сегодня уже занимался. Следующая — ${nextWord}`
  if (isTrainingDay(days, date)) return 'Сегодня день тренировки'
  return `Следующая — ${nextWord}`
}

/** Сколько занятий сделано на неделе даты (пн–вс). */
export const weekCount = (done: string[], date: string): number => done.filter((d) => weekStart(d) === weekStart(date)).length

export const toggleDay = (days: number[], d: number): number[] => (days.includes(d) ? days.filter((x) => x !== d) : [...days, d]).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))

export type ProbeStatus = { kind: 'first' } | { kind: 'due' } | { kind: 'wait'; from: string; last: string }

/** Первый замер — сразу; следующий — не раньше чем через 28 дней после предыдущего. */
export function probeStatus(probes: ProbeRecord[], date: string): ProbeStatus {
  const last = probes.reduce<ProbeRecord | null>((m, p) => (!m || p.date > m.date ? p : m), null)
  if (!last) return { kind: 'first' }
  const from = addDays(last.date, PROBE_EVERY_DAYS)
  return daysBetween(last.date, date) >= PROBE_EVERY_DAYS ? { kind: 'due' } : { kind: 'wait', from, last: last.date }
}
