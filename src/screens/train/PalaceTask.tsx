import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { genPalace } from '../../lib/palace'
import type { PalaceSave } from '../../lib/trainTypes'
import { speed, TEST } from '../../state'
import { feedback } from '../../ui/feedback'
import { useCountdown, usePaused } from '../../ui/pause'
import { CountTask } from '../CountTask'
import type { TaskProps } from './props'

type Phase = 'show' | 'wait' | 'recall' | 'result'
const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/** «Дворец»: по маршруту из мест «положи» в каждое по предмету; пока проходит минута, решаешь примеры (они в лесенку не идут);
 *  потом вспоминаешь предметы по местам. Маршрут, время ожидания и ответы сохраняются: выход их не сбрасывает.
 *  `trialMs` — проба в подборе уровня: места сменяются быстрее, а на паузе стоит и минута ожидания. */
export function PalaceTask({ seed, level, onAnswer, onDone, saved, onSave, trialMs }: TaskProps & { saved?: PalaceSave | undefined; onSave: (p: PalaceSave) => void; trialMs?: number }) {
  const set = useMemo(() => genPalace(seed, level), [seed, level])
  const waitMs = set.waitMs * speed
  const showMs = (trialMs ?? set.showMs) * speed
  const places = set.places.length
  const [initial] = useState<{ phase: Phase; i: number }>(() => {
    if (!saved) return { phase: 'show', i: 0 }
    if (saved.phase === 'wait' && Date.now() >= saved.waitEnd) return { phase: 'recall', i: 0 }
    return { phase: saved.phase, i: saved.i }
  })
  const [phase, setPhase] = useState<Phase>(initial.phase)
  const [i, setI] = useState(initial.i)
  const waitEnd = useRef(saved?.waitEnd ?? 0)
  const [left, setLeft] = useState(() => (saved?.phase === 'wait' ? Math.max(0, saved.waitEnd - Date.now()) : waitMs))
  const [picked, setPicked] = useState<string | null>(null)
  const results = useRef<boolean[]>(saved?.results ?? [])
  const save = useCallback((p: Partial<PalaceSave> & { phase: PalaceSave['phase']; i: number }) => onSave({ waitEnd: waitEnd.current, results: results.current, ...p }), [onSave])

  const next = useCallback(() => {
    if (i + 1 >= places) {
      waitEnd.current = Date.now() + waitMs
      save({ phase: 'wait', i: 0 })
      setLeft(waitMs)
      setPhase('wait')
    } else { save({ phase: 'show', i: i + 1 }); setI(i + 1) }
  }, [i, places, waitMs, save])

  useCountdown(phase === 'show', showMs, i, next)

  const paused = usePaused()
  const frozen = trialMs !== undefined && paused
  useEffect(() => {
    if (!frozen) return
    const t0 = Date.now()
    return () => { waitEnd.current += Date.now() - t0 }
  }, [frozen])
  useEffect(() => {
    if (phase !== 'wait' || frozen) return
    const t = setInterval(() => {
      const l = waitEnd.current - Date.now()
      if (l <= 0) { clearInterval(t); save({ phase: 'recall', i: 0 }); setI(0); setPhase('recall') } else setLeft(l)
    }, 250)
    return () => clearInterval(t)
  }, [phase, save, frozen])

  // Маршрут отвечен целиком: ответы уходят в занятие один раз — и после последнего вопроса, и если на нём вышли и вернулись.
  const finished = useRef(false)
  const finish = useCallback(() => {
    if (finished.current) return
    finished.current = true
    for (const ok of results.current) onAnswer(ok)
    onDone()
  }, [onAnswer, onDone])
  const over = phase === 'recall' && i >= places
  useEffect(() => { if (over) finish() }, [over, finish])

  useCountdown(phase === 'result', 800 * Math.max(speed, 0.25), i, () => {
    if (i + 1 >= places) finish()
    else { setI(i + 1); setPicked(null); setPhase('recall') }
  })

  if (phase === 'show') {
    return (
      <div className="task center" data-testid="palace-show">
        <p className="prompt">Место {i + 1} из {places}. Представь, как предмет лежит здесь</p>
        <div className="pair-card">
          <span className="hint">{set.places[i]}</span>
          <span className="pair-word big">{set.items[i]}</span>
        </div>
        <ol className="route" aria-label="Маршрут">
          {set.places.map((p, k) => <li key={p} className={k === i ? 'now' : k < i ? 'done' : ''}>{p}</li>)}
        </ol>
        <div className="timer run" style={{ animationDuration: `${showMs}ms` }} key={i} />
        <button className="btn secondary" onClick={next}>{i + 1 < places ? 'Следующее место' : 'Запомнил'}</button>
      </div>
    )
  }
  if (phase === 'wait') {
    return (
      <div className="task center" data-testid="palace-wait">
        <p className="palace-back" data-testid="palace-back" aria-live="off">Дворец вернётся через {mmss(left)}</p>
        <p className="hint">Предметы спрошу потом. Пока примеры, на уровень они не влияют.</p>
        <CountTask quiet date={`${seed}:wait`} level={4} rounds={60} startAt={0} onAnswer={() => {}} onDone={() => {}} />
      </div>
    )
  }
  const q = set.questions[i]
  if (!q) return null
  const choose = (o: string) => {
    if (picked !== null) return
    const ok = o === q.answer
    feedback(ok)
    results.current = [...results.current.slice(0, i), ok]
    save({ phase: 'recall', i: i + 1 }) // ответ принят: вышел сейчас — вернёшься к следующему месту
    setPicked(o)
    setPhase('result')
  }
  return (
    <div className="task center" data-testid="palace-q" data-answer={TEST && picked === null ? q.answer : undefined}>
      <p className="prompt"><span>{i + 1} из {set.questions.length}. Что было здесь: <b>{q.place}</b>?</span></p>
      <div className="opts2">
        {q.options.map((o) => {
          const cls = picked === null ? '' : o === q.answer ? 'good' : o === picked ? 'bad' : ''
          return <button key={o} className={`opt ${cls}`} disabled={picked !== null} onClick={() => choose(o)}>{o}</button>
        })}
      </div>
    </div>
  )
}
