// Точки для графиков «Мой путь».
import { shortDate, weekStart } from './dates'
import { levelForDate } from './difficulty'
import type { DayRecord, TaskResult } from './score'
export interface Point { label: string; value: number }

export type Pick = (d: DayRecord) => TaskResult | null | undefined
/** По дням; когда дней больше 14 — средняя доля верных по неделям. */
export function seriesPoints(days: DayRecord[], pick: Pick): { points: Point[]; weekly: boolean } {
  const rows = days.filter((d) => pick(d) && (pick(d)?.total ?? 0) > 0).sort((a, b) => (a.date < b.date ? -1 : 1))
  const val = (d: DayRecord) => ((pick(d)?.correct ?? 0) / (pick(d)?.total ?? 1)) * 100
  if (rows.length <= 14) return { points: rows.map((d) => ({ label: shortDate(d.date), value: val(d) })), weekly: false }
  const by = new Map<string, number[]>()
  for (const d of rows) by.set(weekStart(d.date), [...(by.get(weekStart(d.date)) ?? []), val(d)])
  return { points: [...by].map(([w, v]) => ({ label: `неделя с ${shortDate(w)}`, value: v.reduce((a, b) => a + b, 0) / v.length })), weekly: true }
}

/** Дни с теми же правилами «Где мигнуло», что у последнего: рекорды и графики разных правил не смешиваем. */
export function sameRulesDays(days: DayRecord[]): DayRecord[] {
  const last = days.reduce<DayRecord | null>((m, d) => (!m || d.date > m.date ? d : m), null)
  return days.filter((d) => d.blinkGen === last?.blinkGen)
}

export interface SameLevel { from: { date: string; correct: number }; to: { date: string; correct: number }; total: number }
/** Последний сыгранный день против прошлого дня с такой же сложностью и тем же числом ответов. Разные уровни не сравниваем: воскресенье труднее понедельника.
 *  `blink` — в результат входит «Где мигнуло»: дни с прежними и новыми правилами тоже не сравниваем. */
export function sameLevel(days: DayRecord[], pick: Pick, last?: string, blink = false): SameLevel | null {
  const rows = days.filter((d) => (pick(d)?.total ?? 0) > 0).sort((a, b) => (a.date < b.date ? 1 : -1))
  const to = last ? rows.find((d) => d.date === last) : rows[0]
  if (!to) return null
  const total = pick(to)?.total ?? 0
  const from = rows.find((d) => d.date < to.date && levelForDate(d.date) === levelForDate(to.date) && pick(d)?.total === total && (!blink || d.blinkGen === to.blinkGen))
  const val = (d: DayRecord) => pick(d)?.correct ?? 0
  return from ? { from: { date: from.date, correct: val(from) }, to: { date: to.date, correct: val(to) }, total } : null
}

/** Два результата рядом, без вывода «стал лучше»: по двум дням о росте судить нельзя. */
export const sameLevelText = (c: SameLevel): string => `В дни одной сложности: ${shortDate(c.to.date)} — ${c.to.correct} из ${c.total}, ${shortDate(c.from.date)} — ${c.from.correct} из ${c.total}.`

/** «85%» — последнее значение рядом с названием графика. */
export const lastValue = (points: Point[]): string => (points.length ? `${Math.round((points[points.length - 1] as Point).value)}%` : '')
