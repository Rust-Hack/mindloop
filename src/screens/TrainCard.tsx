import { useState } from 'react'
import { isTrainingDay, probeStatus, weekCount, whenText } from '../lib/schedule'
import { dayMonth } from '../lib/dates'
import { activeProbe, activeTrain } from '../lib/training'
import { getSave, today } from '../state'
import { Days } from '../ui/Days'
import { Row } from '../ui/Rows'
import { More } from '../ui/More'
import type { Route } from './Today'

export const HONEST = 'Для разминки хватит вызова дня. Полная тренировка — 2–3 раза в неделю по 20–30 минут: так устроены занятия в исследованиях. Пользу не обещаем.'
export const PROBE_FIRST = 'Около 6 минут, чтобы потом было с чем сравнивать'

/** Строка «Тренировка» на главном экране: когда следующая или что осталось доиграть. */
export function TrainRow({ go }: { go: (r: Route) => void }) {
  const t = getSave().training
  const date = today()
  const train = activeTrain(t)
  /** Ещё не занимался: «Следующая — в среду» читается как «закрыто». */
  const never = t.blocks.length === 0 && t.done.length === 0 && t.short.length === 0 && String(t.days) === '1,3,6' // дни сам ещё не выбирал
  return <Row icon="training" id="train-card" testId="train-start" title="Тренировка" subId="train-when" sub={train ? `Продолжить · блок ${train.block + 1} из ${train.plan.length}` : never && !isTrainingDay(t.days, date) ? 'Попробуй короткую, около 5\u00a0минут' : whenText(t.days, date, t.done.includes(date))} onClick={() => go('training')} />
}

/** Строка «Контрольный замер»: видна, только когда его пора сделать или закончить. Он не тренировка и не ставит «Сегодня уже занимался». */
export function ProbeRow({ go }: { go: (r: Route) => void }) {
  const save = getSave()
  const probe = activeProbe(save.training)
  const status = probeStatus(save.probes, today())
  if (!probe && status.kind === 'wait') return null
  const line = probe ? `Продолжить · задание ${probe.block + 1} из ${probe.plan.length}` : status.kind === 'first' ? PROBE_FIRST : 'Пора: прошло 4 недели. Около 6 минут.'
  return <Row icon="measure" wide id="probe-card" testId="probe-start" title="Контрольный замер" subId="probe-line" sub={line} onClick={() => go('probe')} />
}

/** «Дни и подробности» на экране выбора тренировки: дни занятий, счёт недели и когда следующий замер. */
export function TrainDetails({ rerender }: { rerender: () => void }) {
  const [open, setOpen] = useState(false)
  const save = getSave()
  const t = save.training
  const date = today()
  const status = probeStatus(save.probes, date)
  const nWeek = weekCount(t.done, date)
  const nShort = weekCount(t.short, date)
  return (
    <section className="train-more">
      <More open={open} onToggle={() => setOpen(!open)} label="Дни и подробности" less="Свернуть" />
      {open && (
        <div className="chart-card extra">
          <p className="hint small" data-testid="train-week">{nWeek + nShort > 0 ? `На этой неделе дней с полной тренировкой: ${nWeek}, с короткой: ${nShort}.` : 'На этой неделе занятий ещё не было.'}</p>
          <Days days={t.days} onChange={rerender} />
          <p className="hint small" data-testid="honest">{HONEST}</p>
          {status.kind === 'wait' && <p className="hint small" data-testid="probe-wait">Контрольный замер раз в 4 недели. Последний: {dayMonth(status.last)}, следующий — с {dayMonth(status.from)}.</p>}
        </div>
      )}
    </section>
  )
}
