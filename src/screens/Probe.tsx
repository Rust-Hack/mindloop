import { useState } from 'react'
import { plural } from '../lib/dates'
import { PROBE_NOTE, PROBE_PLAN, RULE_BOARDS, STOP_COUNT, headline, lines } from '../lib/probe'
import { HOWTO_OF, TITLE } from '../lib/tasks'
import { activeProbe, isProbeFinished, newSession } from '../lib/training'
import type { BackResult, ProbeRecord, RuleResult, StopResult, TrainSession } from '../lib/trainTypes'
import { addProbe, getSave, getTraining, patch, setTraining, SHORT, today } from '../state'
import { Bar } from '../ui/Bar'
import { Play } from '../ui/Play'
import { usePaused } from '../ui/pause'
import { HowTo } from './HowTo'
import { BackTask } from './train/BackTask'
import { RuleFindTask } from './train/RuleFindTask'
import { StopTask } from './train/StopTask'
import { Head } from '../ui/Head'
import { useTop } from '../ui/top'

type Phase = 'intro' | 'howto' | 'play' | 'summary'

/** Продолжаем начатый замер или готовим новый. Новый пишется в сохранение, когда закончено первое задание. */
const begin = (): TrainSession => activeProbe(getTraining()) ?? newSession('probe', today(), 'probe', [...PROBE_PLAN], getTraining())

/** Контрольный замер: три задания, которых нет в тренировках, без подстройки. Незаконченное задание начинается заново. */
export function Probe({ onExit }: { onExit: () => void }) {
  const [s, setS] = useState<TrainSession>(begin)
  const [phase, setPhase] = useState<Phase>(() => (isProbeFinished(s) ? 'summary' : 'intro'))
  useTop(phase)
  const paused = usePaused()
  const probes = getSave().probes
  const index = s.block >= s.plan.length ? probes.length - 1 : probes.length

  const save = (ns: TrainSession) => { setS(ns); setTraining({ ...getTraining(), probe: ns }) }

  if (phase === 'summary') {
    const cur = probes[probes.length - 1]
    const prev = probes[probes.length - 2]
    const ls = cur && prev ? lines(prev, cur) : []
    const close = () => { setTraining({ ...getTraining(), probe: null }); onExit() }
    return (
      <main className="screen" data-testid="probe-summary">
        <p className="eyebrow">Контрольный замер</p>
        <h2 data-testid="probe-headline">{headline(ls)}</h2>
        {cur && (
          <ul className="rows">
            {cur.stop && <li><b>{TITLE.stop}</b><span>верных {cur.stop.acc}%, {cur.stop.rt > 0 ? `быстрота ${cur.stop.rt} мс` : 'быстроту не измерили: ни одного верного нажатия'}</span></li>}
            {cur.rulefind && <li><b>{TITLE.rulefind}</b><span>точность {cur.rulefind.acc}%, {String(cur.rulefind.secs).replace('.', ',')} с на доску</span></li>}
            {cur.back && <li><b>{TITLE.back}</b><span>{cur.back.span} {plural(cur.back.span, 'цифра', 'цифры', 'цифр')}</span></li>}
          </ul>
        )}
        {ls.length > 0 && <ul className="rows" data-testid="probe-lines">{ls.map((l) => <li key={l.task}><b>{TITLE[l.task]}</b><span>{l.text}</span></li>)}</ul>}
        <p className="hint">{PROBE_NOTE} Результат одного замера колеблется, смотри на ряд из нескольких.</p>
        <div className="foot"><button className="btn" onClick={close}>Готово</button></div>
      </main>
    )
  }

  const task = s.plan[s.block] as string
  const key = HOWTO_OF[task] as string
  const finishTask = (patchRec: Partial<ProbeRecord>) => {
    const partial = { ...s.partial, ...patchRec }
    const ns: TrainSession = { ...s, block: s.block + 1, partial }
    if (ns.block >= ns.plan.length) {
      const rec: ProbeRecord = { date: today(), index: probes.length, ...partial }
      addProbe(rec)
      // замер не считается тренировкой: дату в `done` не пишем
      setTraining({ ...getTraining(), probe: ns })
      setS(ns)
      setPhase('summary')
    } else {
      save(ns)
      setPhase('intro')
    }
  }

  if (phase === 'intro') {
    return (
      <main className="screen block-intro" data-testid="probe-intro">
        <Head label="Контрольный замер" onBack={onExit} text="Выйти" />
        <ol className="steps" aria-label={`Задание ${s.block + 1} из ${s.plan.length}`}>
          {s.plan.map((_, i) => <li key={i} className={i < s.block ? 'done' : i === s.block ? 'now' : ''} />)}
        </ol>
        <section className="block-card">
          <p className="hint">Задание {s.block + 1} из {s.plan.length}</p>
          <h2>{TITLE[task]}</h2>
          <p>Около 2 минут. Условия всегда одни и те же, поэтому замер можно сравнить с прошлым.</p>
          <p className="hint">Прервёшь задание — начнёшь его заново.</p>
        </section>
        {s.block === 0 && (
          <section className="chart-card" data-testid="probe-plan">
            <h3>В этом замере</h3>
            <ol className="plan-rows tight">{s.plan.map((id, i) => <li key={id}><span>{i + 1}. {TITLE[id]}</span></li>)}</ol>
          </section>
        )}
        <div className="foot"><button className="btn" onClick={() => setPhase(getSave().seenHowTo[key] ? 'play' : 'howto')}>Начать</button></div>
      </main>
    )
  }
  if (phase === 'howto') return <HowTo onBack={onExit} keyName={key} probe={index} onOk={() => { patch({ seenHowTo: { ...getSave().seenHowTo, [key]: true } }); setPhase('play') }} />

  // Пауза прерывает замер: задание снимаем с экрана и после паузы начинаем заново, иначе условия были бы разными.
  let body
  if (task === 'stop') body = <StopTask key={task} index={index} count={SHORT ? 12 : STOP_COUNT} onDone={(r: StopResult) => finishTask({ stop: r })} />
  else if (task === 'rulefind') body = <RuleFindTask key={task} index={index} boards={SHORT ? 1 : RULE_BOARDS} onDone={(r: RuleResult) => finishTask({ rulefind: r })} />
  else body = <BackTask key={task} index={index} onDone={(r: BackResult) => finishTask({ back: r })} />
  return (
    <Play data-testid="probe-play" data-task={task}>
      <Bar label={`Замер · ${TITLE[task]}`} steps={s.plan.length} current={s.block} onExit={onExit} what="замера" note="Это задание начнётся заново, даже если останешься. Готовые задания замера сохранятся." awayNote="Замер прервался, поэтому это задание начнётся заново." timed />
      {paused ? null : body}
    </Play>
  )
}
