import { useMemo, useRef, useState } from 'react'
import { CELLS, genOrder } from '../../lib/order'
import { speed, TEST } from '../../state'
import { feedback } from '../../ui/feedback'
import { TaskTop } from '../../ui/TaskTop'
import { useCountdown } from '../../ui/pause'
import type { TaskProps } from './props'

type Phase = 'show' | 'input' | 'result'

/** «Повтори порядок»: клетки загораются по одной; нажми их в том же порядке (или в обратном, если так сказано). */
export function OrderTask({ seed, level, rounds, startAt, onAnswer, onDone }: TaskProps) {
  const set = useMemo(() => genOrder(seed, level, rounds), [seed, level, rounds])
  const [i, setI] = useState(startAt)
  const [phase, setPhase] = useState<Phase>('show')
  const [step, setStep] = useState(0) // шаг показа: 0 — пауза перед началом, 1, 3, 5… — горит клетка, 2, 4… — пауза между ними
  const [taps, setTaps] = useState<number[]>([])
  const [ok, setOk] = useState(true)
  const answered = useRef(false)
  const r = set.rounds[i]
  const pace = Math.max(speed, 0.25)

  const lit = phase === 'show' && step % 2 === 1 ? (r?.seq[(step - 1) / 2] ?? -1) : -1

  useCountdown(phase === 'show' && !!r, (step === 0 ? 600 : step % 2 === 1 ? set.showMs : 250) * pace, `${i}:${step}`, () => {
    if (step >= (r?.seq.length ?? 0) * 2) setPhase('input')
    else setStep(step + 1)
  })
  useCountdown(phase === 'result', (ok ? 1000 : 2200) * pace, i, () => {
    if (i + 1 >= set.rounds.length) onDone()
    else { setI(i + 1); setTaps([]); setOk(true); setStep(0); answered.current = false; setPhase('show') }
  })

  if (!r) return null
  const tap = (c: number) => {
    if (phase !== 'input' || answered.current) return
    if (taps.includes(c)) return // клетки в ряду не повторяются: это случайное второе касание
    const next = [...taps, c]
    const good = r.expect[taps.length] === c
    setTaps(next)
    if (!good || next.length === r.expect.length) {
      answered.current = true
      feedback(good)
      onAnswer(good)
      setOk(good)
      setPhase('result')
    }
  }
  const hint = phase === 'show' ? 'Смотри и запоминай порядок' : phase === 'input' ? (r.reverse ? 'Теперь нажми в обратном порядке: с последней' : 'Теперь нажми в том же порядке') : ok ? 'Верно' : 'Не так. Вот верный порядок'
  return (
    <div className="task center task-order" data-testid="order" data-answer={TEST && phase === 'input' ? r.expect.join(',') : undefined}>
      <TaskTop n={i + 1} of={set.rounds.length} note={r.reverse ? 'в обратном порядке' : 'в прямом порядке'} />
      <p className="hint" aria-live="polite">{hint}</p>
      <div className="order-grid">
        {Array.from({ length: CELLS }, (_, c) => {
          const shown = phase === 'result' ? r.seq.indexOf(c) : -1
          const cls = c === lit ? 'lit' : phase !== 'show' && taps.includes(c) ? (phase === 'result' && !ok && taps[taps.length - 1] === c ? 'bad' : 'good') : ''
          return (
            <button key={c} className={`order-cell ${cls}`} data-cell={c} disabled={phase !== 'input'} onClick={() => tap(c)} aria-label={`Клетка ${c + 1}`}>
              {shown >= 0 && !ok ? <span className="order-n">{r.reverse ? r.seq.length - shown : shown + 1}</span> : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
