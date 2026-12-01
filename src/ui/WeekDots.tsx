import { addDays, weekdayNumber } from '../lib/dates'

const SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']

/** Последние 7 дней: сыгранные закрашены, сегодня обведено. Жива ли серия, видно без слов. */
export function WeekDots({ today, played }: { today: string; played: Set<string> }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  return (
    <ol className="week" aria-label="Последние 7 дней">
      {days.map((d) => (
        <li key={d} className={`${played.has(d) ? 'on' : ''} ${d === today ? 'now' : ''}`}>
          <span className="dot" aria-label={played.has(d) ? 'сыграно' : d === today ? 'сегодня, ещё не сыграно' : 'не сыграно'} />
          <span className="wd">{SHORT[weekdayNumber(d)]}</span>
        </li>
      ))}
    </ol>
  )
}
