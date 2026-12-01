// Точки для графиков «Мой путь».
import { shortDate, weekStart } from './dates'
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
