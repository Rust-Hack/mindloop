import { dayTotal, partsLine, TASKS, type DayRecord } from '../lib/score'

/** Счёт дня: крупно — сколько верных всего, под ним по заданиям. */
export function DayResult({ day }: { day: Pick<DayRecord, 'tasks' | 'yesterday' | 'date' | 'memorized'> }) {
  const total = dayTotal(day)
  const parts = [
    ...TASKS.flatMap((t) => { const r = day.tasks[t.id]; return r ? [{ name: t.short, r }] : [] }),
    ...(day.yesterday ? [{ name: 'вчерашнее', r: day.yesterday }] : []),
  ]
  return (
    <>
      {total && <p className="total" data-testid="day-total">{total.correct} из {total.total}</p>}
      <ul className="parts" data-testid="day-parts" aria-label={partsLine(day)}>
        {parts.map(({ name, r }) => <li key={name}><b>{r.correct} из {r.total}</b><span>{name}</span></li>)}
      </ul>
    </>
  )
}
