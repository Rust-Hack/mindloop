import { useState, type ReactNode } from 'react'
import { probeStatus, weekCount, whenText } from '../lib/schedule'
import { daysBetween, longDate } from '../lib/dates'
import { activeProbe, activeTrain } from '../lib/training'
import { getSave, today } from '../state'
import { Days } from '../ui/Days'
import type { Route } from './Today'

export const HONEST = 'Для разминки хватит вызова дня. Тренировка — 2–3 раза в неделю по 20–30 минут: так устроены занятия в исследованиях. Пользу не обещаем.'
export const PROBE_FIRST = 'Контрольный замер, около 6 минут. Сделай в первую неделю, чтобы было с чем сравнивать.'

const dayMonth = (d: string) => longDate(d).replace(/,.*/, '')

/** Карточка «Тренировка» на главном экране: заголовок, когда следующая и кнопка — сразу; дни и пояснения ниже.
 *  Контрольный замер — отдельная карточка: он не тренировка и не ставит «Сегодня уже занимался». */
export function TrainCard({ go, rerender, piggy }: { go: (r: Route) => void; rerender: () => void; piggy?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const save = getSave()
  const t = save.training
  const date = today()
  const train = activeTrain(t)
  const probe = activeProbe(t.session)
  const status = probeStatus(save.probes, date)
  const doneToday = t.done.includes(date)
  const nWeek = weekCount(t.done, date)

  const probeLine = probe ? `Замер начат: задание ${probe.block + 1} из ${probe.plan.length}.`
    : status.kind === 'first' ? PROBE_FIRST
    : status.kind === 'due' ? 'Пора на контрольный замер: прошло 4 недели. Около 6 минут.'
    : `Контрольный замер раз в 4 недели. Последний: ${dayMonth(status.last)}, следующий — с ${dayMonth(status.from)} (через ${daysBetween(date, status.from)} дн.).`
  const canProbe = !train && (probe !== null || status.kind !== 'wait')

  return (
    <>
      <div className="duo">
        <section className="train-card tile" data-testid="train-card" aria-labelledby="train-title">
          <h2 id="train-title">Тренировка</h2>
          <p className="when" data-testid="train-when">{whenText(t.days, date, doneToday)}</p>
          {probe
            ? <p className="hint small">Идёт контрольный замер: сначала закончи его.</p>
            : <button className="btn" data-testid="train-start" onClick={() => go('training')}>{train ? `Продолжить тренировку · блок ${train.block + 1} из ${train.plan.length}` : 'Начать тренировку'}</button>}
        </section>
        {piggy}
      </div>
      <section className="train-card train-more">
        <div className={`extra ${open ? 'open' : ''}`}>
          <p className="hint small" data-testid="train-week">Тренировка: около 25 минут, 4 блока.{nWeek > 0 ? ` На этой неделе занятий: ${nWeek}.` : ''}</p>
          <Days days={t.days} onChange={rerender} />
          <p className="hint small" data-testid="honest">{HONEST}</p>
        </div>
        <button className="link more" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Свернуть' : 'Дни и подробности'}</button>
      </section>
      <section className="train-card probe-card" data-testid="probe-card" aria-labelledby="probe-card-title">
        <h2 id="probe-card-title">Контрольный замер</h2>
        <p className="hint small" data-testid="probe-line">{probeLine}</p>
        {canProbe && <button className="btn secondary" data-testid="probe-start" onClick={() => go('probe')}>{probe ? 'Продолжить замер' : 'Сделать замер'}</button>}
      </section>
    </>
  )
}
