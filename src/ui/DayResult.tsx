import type { ReactNode } from 'react'
import { dayTotal, partsLine, TASKS, type DayRecord } from '../lib/score'

/** Счёт дня: крупно — сколько верных всего, под ним по заданиям. */
export function DayResult({ day, hero }: { /** Герой рядом со счётом; с ним — и заголовок. */ hero?: ReactNode; day: Pick<DayRecord, 'tasks' | 'yesterday' | 'date' | 'memorized'> }) {
  const total = dayTotal(day)
  const parts = [
    ...TASKS.flatMap((t) => { const r = day.tasks[t.id]; return r ? [{ name: t.short, r }] : [] }),
    ...(day.yesterday ? [{ name: 'вчерашнее', r: day.yesterday }] : []),
  ]
  return (
    <>
      <div className="score">
        {hero}
        <div>
          {hero !== undefined && <h2>Вызов пройден</h2>}
          {total && <p className="total" data-testid="day-total">{total.correct} из {total.total}</p>}
        </div>
      </div>
      <ul className="parts" data-testid="day-parts" aria-label={partsLine(day)}>
        {parts.map(({ name, r }) => <li key={name}><b>{r.correct} из {r.total}</b><span>{name}</span><i className="meter" aria-hidden="true"><i style={{ width: `${Math.round((r.correct / Math.max(1, r.total)) * 100)}%` }} /></i></li>)}
      </ul>
    </>
  )
}
