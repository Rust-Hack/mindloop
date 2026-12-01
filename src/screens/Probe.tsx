import { useState } from 'react'
import { plural } from '../lib/dates'
import { PROBE_NOTE, PROBE_PLAN, RULE_BOARDS, STOP_COUNT, headline, lines } from '../lib/probe'
import { HOWTO_OF, TITLE } from '../lib/tasks'
import { isFinished, isProbeFinished, newSession } from '../lib/training'
import type { BackResult, ProbeRecord, RuleResult, StopResult, TrainSession } from '../lib/trainTypes'
import { addProbe, getSave, getTraining, patch, setTraining, SHORT, today } from '../state'
import { Bar } from '../ui/Bar'
import { HowTo } from './HowTo'
import { BackTask } from './train/BackTask'
import { RuleFindTask } from './train/RuleFindTask'
import { StopTask } from './train/StopTask'

type Phase = 'intro' | 'howto' | 'play' | 'summary'

function begin(): TrainSession | null {
  const t = getTraining()
  if (t.session && (t.session.kind === 'train' ? !isFinished(t.session) : !isProbeFinished(t.session))) return t.session
  const s = newSession('probe', today(), 'probe', [...PROBE_PLAN], t)
  setTraining({ ...t, session: s })
  return s
}

/** Контрольный замер: три задания, которых нет в тренировках, без подстройки. Незаконченное задание начинается заново. */
export function Probe({ onExit }: { onExit: () => void }) {
  const [s, setS] = useState<TrainSession | null>(begin)
  const [phase, setPhase] = useState<Phase>(() => (s && s.kind === 'probe' && isProbeFinished(s) ? 'summary' : 'intro'))
  const probes = getSave().probes
  const index = s?.kind === 'probe' && s.block >= s.plan.length ? probes.length - 1 : probes.length

  if (!s) return null
  if (s.kind !== 'probe') {
    return (
      <main className="screen">
        <header className="bar"><button className="link" onClick={onExit}>Назад</button><span className="bar-label">Контрольный замер</span></header>
        <p className="notice">Сначала закончи тренировку: она уже начата.</p>
      </main>
    )
  }

  const save = (ns: TrainSession) => { setS(ns); setTraining({ ...getTraining(), session: ns }) }

  if (phase === 'summary') {
    const cur = probes[probes.length - 1]
    const prev = probes[probes.length - 2]
    const ls = cur && prev ? lines(prev, cur) : []
    const close = () => { setTraining({ ...getTraining(), session: null }); onExit() }
    return (
      <main className="screen" data-testid="probe-summary">
        <p className="eyebrow">Контрольный замер</p>
        <h2 data-testid="probe-headline">{headline(ls)}</h2>
        {cur && (
          <ul className="rows">
            {cur.stop && <li><b>{TITLE.stop}</b><span>верных {cur.stop.acc}%, быстрота {cur.stop.rt} мс</span></li>}
            {cur.rulefind && <li><b>{TITLE.rulefind}</b><span>точность {cur.rulefind.acc}%, {String(cur.rulefind.secs).replace('.', ',')} с на доску</span></li>}
            {cur.back && <li><b>{TITLE.back}</b><span>{cur.back.span} {plural(cur.back.span, 'цифра', 'цифры', 'цифр')}</span></li>}
          </ul>
        )}
        {ls.length > 0 && <ul className="rows" data-testid="probe-lines">{ls.map((l) => <li key={l.task}><b>{TITLE[l.task]}</b><span>{l.text}</span></li>)}</ul>}
        <p className="hint">{PROBE_NOTE} Результат одного замера колеблется, смотри на ряд из нескольких.</p>
        <button className="btn" onClick={close}>Готово</button>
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
      setTraining({ ...getTraining(), session: ns })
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
        <header className="bar"><button className="link" onClick={onExit}>Выйти</button><span className="bar-label">Контрольный замер</span></header>
        <ol className="steps" aria-label={`Задание ${s.block + 1} из ${s.plan.length}`}>
          {s.plan.map((_, i) => <li key={i} className={i < s.block ? 'done' : i === s.block ? 'now' : ''} />)}
        </ol>
        <p className="eyebrow">Задание {s.block + 1} из {s.plan.length}</p>
        <h2>{TITLE[task]}</h2>
        <p className="lead small">Около 2 минут. Условия всегда одни и те же, подстройки нет: так замер можно сравнивать с прошлым.</p>
        <button className="btn" onClick={() => setPhase(getSave().seenHowTo[key] ? 'play' : 'howto')}>Начать</button>
        <button className="btn secondary" onClick={onExit}>Выйти</button>
        <p className="hint">Если выйдешь посреди задания, оно начнётся заново.</p>
      </main>
    )
  }
  if (phase === 'howto') return <HowTo keyName={key} onOk={() => { patch({ seenHowTo: { ...getSave().seenHowTo, [key]: true } }); setPhase('play') }} />

  let body
  if (task === 'stop') body = <StopTask key={task} index={index} count={SHORT ? 12 : STOP_COUNT} onDone={(r: StopResult) => finishTask({ stop: r })} />
  else if (task === 'rulefind') body = <RuleFindTask key={task} index={index} boards={SHORT ? 1 : RULE_BOARDS} onDone={(r: RuleResult) => finishTask({ rulefind: r })} />
  else body = <BackTask key={task} index={index} onDone={(r: BackResult) => finishTask({ back: r })} />
  return (
    <main className="screen play" data-testid="probe-play" data-task={task}>
      <Bar label={`Замер · ${TITLE[task]}`} steps={s.plan.length} current={s.block} onExit={onExit} what="замера" note="Это задание начнётся заново. Готовые задания замера сохранятся." />
      {body}
    </main>
  )
}
