import { DAY_SHORT, toggleDay } from '../lib/schedule'
import { getTraining, setTraining } from '../state'

const ORDER = [1, 2, 3, 4, 5, 6, 0]

/** Дни тренировок: нажатием включается и выключается. По умолчанию пн, ср, сб. */
export function Days({ days, onChange }: { days: number[]; onChange: () => void }) {
  return (
    <ul className="days" aria-label="Дни тренировок" data-testid="days">
      {ORDER.map((d) => (
        <li key={d}>
          <button aria-pressed={days.includes(d)} data-day={d} onClick={() => { setTraining({ ...getTraining(), days: toggleDay(days, d) }); onChange() }}>{DAY_SHORT[d]}</button>
        </li>
      ))}
    </ul>
  )
}
