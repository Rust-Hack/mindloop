import { longDate } from '../lib/dates'
import { difficultyLabel } from '../lib/difficulty'
import { dayTotal } from '../lib/score'
import { pastDates } from '../lib/shield'
import { getSave, today } from '../state'
import { Head } from '../ui/Head'
import { Row, Rows } from '../ui/Rows'

/** «Прошлые вызовы»: любой из последних 30 дней, без зачёта. */
export function Past({ onBack, onPlay }: { onBack: () => void; onPlay: (date: string) => void }) {
  const save = getSave()
  const line = (d: string): string => {
    const day = save.days[d]
    const mine = day ? dayTotal(day) : null
    const later = save.past[d]
    return mine ? `Твой результат: ${mine.correct} из ${mine.total}` : later ? `Без зачёта: ${later.correct} из ${later.total}` : `Не сыгран, уровень ${difficultyLabel(d)}`
  }
  return (
    <main className="screen" data-testid="past">
      <Head label="Прошлые вызовы" onBack={onBack} />
      <p className="hint">Три задания того дня, без капсулы. На серию и результат сегодняшнего вызова не влияет.</p>
      <Rows>
        {pastDates(today()).map((d) => <Row key={d} title={longDate(d)} sub={line(d)} testId={`past-${d}`} onClick={() => onPlay(d)} />)}
      </Rows>
    </main>
  )
}
