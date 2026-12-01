import { useCallback, useEffect, useRef, useState } from 'react'
import { ladderNote } from '../lib/ladder'
import { Mascot } from '../Mascot'
import { poseFor } from '../lib/score'
import { TITLE, BLOCK_MINUTES, HOWTO_OF, setRounds } from '../lib/tasks'
import { completeSet, isFinished, isProbeFinished, levelOf, newSession, pickPlan, recordAnswer, seedOf, taskOf } from '../lib/training'
import type { TrainingData } from '../lib/trainTypes'
import { getSave, getTraining, patch, PLAN_OVERRIDE, SHORT, setTraining, today } from '../state'
import { Bar } from '../ui/Bar'
import { BlinkTask } from './BlinkTask'
import { CountTask } from './CountTask'
import { FindTask } from './FindTask'
import { HowTo } from './HowTo'
import { NextTask } from './train/NextTask'
import { OrderTask } from './train/OrderTask'
import { PalaceTask } from './train/PalaceTask'
import { ShiftTask } from './train/ShiftTask'

const pct = (c: number, t: number) => (t > 0 ? `${Math.round((c / t) * 100)}%` : '—')
function begin(): TrainingData {
  let t = getTraining()
  if (t.session && t.session.kind === 'train' && !isFinished(t.session)) return t
  if (t.session && t.session.kind === 'probe' && !isProbeFinished(t.session)) return t // идёт замер: тренировку поверх не начинаем (экран это покажет)
  if (t.session) t = { ...t, session: null } // незакрытый итог прошлого занятия
  const plan = PLAN_OVERRIDE ?? pickPlan(t, Math.random)
  t = { ...t, session: newSession('train', today(), Math.random().toString(36).slice(2, 8), plan, t) }
  setTraining(t)
  return t
}

type Phase = 'intro' | 'howto' | 'play' | 'summary'

/** Тренировка: 4 блока по 5–7 минут с паузой между ними. Ход пишется после каждого ответа. */
export function Training({ onExit }: { onExit: () => void }) {
  const [t, setT] = useState<TrainingData>(begin)
  const ref = useRef(t)
  const s0 = t.session
  const [phase, setPhase] = useState<Phase>(() => (s0 && s0.kind === 'train' && isFinished(s0) ? 'summary' : s0 && (s0.done > 0 || s0.set > 0 || s0.palace) ? 'play' : 'intro'))
  /** Последнее решение «лесенки» простыми словами. */
  const [note, setNote] = useState<{ task: string; text: string } | null>(null)

  const update = useCallback((nt: TrainingData) => { ref.current = nt; setT(nt); setTraining(nt) }, [])

  const s = t.session
  const task = s && s.kind === 'train' ? taskOf(s) : ''
  const level = s && s.kind === 'train' ? levelOf(t, task) : 1
  const rounds = s && s.kind === 'train' ? setRounds(task, level) : 0

  const onAnswer = useCallback((ok: boolean) => {
    const cur = ref.current
    if (!cur.session) return
    const r = setRounds(taskOf(cur.session), levelOf(cur, taskOf(cur.session)))
    update({ ...cur, session: recordAnswer(cur.session, ok, r) })
  }, [update])

  const onSetDone = useCallback(() => {
    const out = completeSet(ref.current, today(), SHORT)
    update(out.training)
    if (out.decided) setNote({ task: out.task, text: ladderNote(out.decided) })
    setPhase(out.sessionFinished ? 'summary' : out.blockFinished ? 'intro' : 'play')
  }, [update])

  // Вышли, когда последний ответ подхода уже дан, — подход закрываем сразу при возврате.
  useEffect(() => {
    const cur = ref.current
    if (phase === 'play' && cur.session && cur.session.kind === 'train' && cur.session.done >= setRounds(taskOf(cur.session), levelOf(cur, taskOf(cur.session)))) onSetDone()
  }, [phase, onSetDone])

  if (!s) return null
  if (s.kind !== 'train') {
    return (
      <main className="screen">
        <header className="bar"><button className="link" onClick={onExit}>Назад</button><span className="bar-label">Тренировка</span></header>
        <p className="notice">Сначала закончи контрольный замер: он уже начат.</p>
      </main>
    )
  }

  if (phase === 'summary') {
    const close = () => { update({ ...ref.current, session: null }); onExit() }
    const total = s.log.reduce((a, l) => a + l.total, 0)
    const pose = poseFor(total ? s.log.reduce((a, l) => a + l.correct, 0) / total : null)
    return (
      <main className="screen" data-testid="train-summary">
        {pose && <Mascot pose={pose} size={80} className="mascot-result" />}
        <p className="eyebrow">Тренировка готова</p>
        <h2>Занятие закончено</h2>
        <ul className="rows">
          {s.log.map((l) => (
            <li key={l.task}>
              <b>{TITLE[l.task]}</b>
              <span>верных {pct(l.correct, l.total)} · уровень {l.to === l.from ? l.to : `${l.from} → ${l.to}`}</span>
            </li>
          ))}
        </ul>
        {note && <p className="ladder-note" data-testid="ladder-note">{TITLE[note.task]}: {note.text}</p>}
        <p className="hint">Уровень здесь — про сами задания игры: это «стал лучше в игре». Как идёт дело, видно в «Моём пути».</p>
        <button className="btn" onClick={close}>Готово</button>
      </main>
    )
  }

  const key = HOWTO_OF[task] as string
  const label = `Блок ${s.block + 1} из ${s.plan.length} · ${TITLE[task]}`

  if (phase === 'intro') {
    const prev = s.log[s.log.length - 1]
    return (
      <main className="screen block-intro" data-testid="block-intro">
        <header className="bar"><button className="link" onClick={onExit}>Выйти</button><span className="bar-label">Тренировка</span></header>
        <ol className="steps" aria-label={`Блок ${s.block + 1} из ${s.plan.length}`}>
          {s.plan.map((_, i) => <li key={i} className={i < s.block ? 'done' : i === s.block ? 'now' : ''} />)}
        </ol>
        {prev && <p className="notice" data-testid="prev-block">Пауза. Прошлый блок: {TITLE[prev.task]}, верных {pct(prev.correct, prev.total)}.</p>}
        {note && <p className="ladder-note" data-testid="ladder-note">{TITLE[note.task]}: {note.text}</p>}
        <p className="eyebrow" data-testid="block-count">Блок {s.block + 1} из {s.plan.length}</p>
        <h2>{TITLE[task]}</h2>
        <p className="lead small">Около {BLOCK_MINUTES[task] ?? 5} минут. Твой уровень в этом задании: {level} из 20.</p>
        <button className="btn" onClick={() => { setPhase(getSave().seenHowTo[key] ? 'play' : 'howto') }}>Начать блок</button>
        <button className="btn secondary" onClick={onExit}>Закончить на сегодня</button>
        <p className="hint">Можно выйти в любой момент: продолжишь с того же места.</p>
      </main>
    )
  }
  if (phase === 'howto') return <HowTo keyName={key} onOk={() => { patch({ seenHowTo: { ...getSave().seenHowTo, [key]: true } }); setPhase('play') }} />

  const k = `${s.block}-${s.set}`
  const p = { startAt: s.done, onAnswer, onDone: onSetDone }
  const common = { seed: seedOf(s), level, rounds }
  let body
  if (task === 'find') body = <FindTask key={k} {...p} date={common.seed} level={level} rounds={rounds} />
  else if (task === 'blink') body = <BlinkTask key={k} {...p} date={common.seed} level={level} rounds={rounds} />
  else if (task === 'count') body = <CountTask key={k} {...p} date={common.seed} level={level} rounds={rounds} />
  else if (task === 'shift') body = <ShiftTask key={k} {...p} {...common} />
  else if (task === 'next') body = <NextTask key={k} {...p} {...common} />
  else if (task === 'order') body = <OrderTask key={k} {...p} {...common} />
  else body = <PalaceTask key={k} {...p} {...common} saved={s.palace} onSave={(pl) => { const cur = ref.current; if (cur.session) update({ ...cur, session: { ...cur.session, palace: pl } }) }} />

  return (
    <main className="screen play" data-testid="training-play" data-task={task}>
      <Bar label={label} steps={s.plan.length} current={s.block} onExit={onExit} what="тренировки" />
      <p className="level-chip" data-testid="level-chip">Уровень {level}</p>
      {note && note.task === task && <p className="ladder-note" data-testid="ladder-note" role="status">{note.text}</p>}
      {body}
    </main>
  )
}
