import { Icon } from './Icon'
import { addDays, weekdayNumber } from '../lib/dates'

const SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']

/** Последние 7 дней: сыгранные закрашены, сегодня обведено. Жива ли серия, видно без слов. */
export function WeekDots({ today, played, shields = [] }: { today: string; played: Set<string>; /** Пропуски, которые прикрыл щит. */ shields?: string[] }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  return (
    <ol className="week" aria-label="Последние 7 дней">
      {days.map((d) => (
        <li key={d} className={`${played.has(d) ? 'on' : ''} ${d === today ? 'now' : ''}`}>
          <span className="dot" role="img" aria-label={played.has(d) ? 'сыграно' : shields.includes(d) ? 'пропуск, серию сохранил щит' : d === today ? 'сегодня, ещё не сыграно' : 'не сыграно'}>{played.has(d) && <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}{!played.has(d) && shields.includes(d) && <Icon id="shield" size={16} />}</span>
          <span className="wd">{SHORT[weekdayNumber(d)]}</span>
        </li>
      ))}
    </ol>
  )
}
