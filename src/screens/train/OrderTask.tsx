import { useEffect, useMemo, useRef, useState } from 'react'
import { CELLS, genOrder } from '../../lib/order'
import { speed, TEST } from '../../state'
import { feedback } from '../../ui/feedback'
import type { TaskProps } from './props'

type Phase = 'show' | 'input' | 'result'

/** «Повтори порядок»: клетки загораются по одной; нажми их в том же порядке (или в обратном, если так сказано). */
export function OrderTask({ seed, level, rounds, startAt, onAnswer, onDone }: TaskProps) {
  const set = useMemo(() => genOrder(seed, level, rounds), [seed, level, rounds])
  const [i, setI] = useState(startAt)
  const [phase, setPhase] = useState<Phase>('show')
  const [lit, setLit] = useState(-1)
  const [taps, setTaps] = useState<number[]>([])
  const [ok, setOk] = useState(true)
  const answered = useRef(false)
  const r = set.rounds[i]
  const pace = Math.max(speed, 0.25)

  useEffect(() => {
    if (phase !== 'show' || !r) return
    let k = -1
    const timers: ReturnType<typeof setTimeout>[] = []
    const step = () => {
      k++
      if (k >= r.seq.length) { setLit(-1); setPhase('input'); return }
      setLit(r.seq[k] as number)
      timers.push(setTimeout(() => { setLit(-1); timers.push(setTimeout(step, 250 * pace)) }, set.showMs * pace))
    }
    timers.push(setTimeout(step, 600 * pace))
    return () => timers.forEach(clearTimeout)
  }, [phase, i, r, set.showMs, pace])

  useEffect(() => {
    if (phase !== 'result') return
    const t = setTimeout(() => {
      if (i + 1 >= set.rounds.length) onDone()
      else { setI(i + 1); setTaps([]); setOk(true); answered.current = false; setPhase('show') }
    }, 1000 * pace)
    return () => clearTimeout(t)
  }, [phase, i, set.rounds.length, onDone, pace])

  if (!r) return null
  const tap = (c: number) => {
    if (phase !== 'input' || answered.current) return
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
  const hint = phase === 'show' ? 'Смотри и запоминай порядок' : phase === 'input' ? (r.reverse ? 'Теперь нажми в обратном порядке: с последней' : 'Теперь нажми в том же порядке') : ok ? 'Верно' : 'Не тот порядок'
  return (
    <div className="task center" data-testid="order" data-answer={TEST && phase === 'input' ? r.expect.join(',') : undefined}>
      <p className="prompt">{i + 1} из {set.rounds.length} · {r.reverse ? 'в обратном порядке' : 'в прямом порядке'}</p>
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
