import { useEffect, useMemo, useRef, useState } from 'react'
import { BACK_SHOW_MS, backResult, backStart, backStep, genBackSeq, type BackState } from '../../lib/probe'
import type { BackResult } from '../../lib/trainTypes'
import { speed, TEST } from '../../state'
import { feedback } from '../../ui/feedback'

type Phase = 'show' | 'input' | 'result'

/** «Числа назад» (замер): цифры по одной, потом нажми их в обратном порядке. Ряд растёт, пока не ошибся дважды. */
export function BackTask({ index, onDone }: { index: number; onDone: (r: BackResult) => void }) {
  const [st, setSt] = useState<BackState>(backStart)
  const [phase, setPhase] = useState<Phase>('show')
  const [shownDigit, setShownDigit] = useState<number | null>(null)
  const [taps, setTaps] = useState<number[]>([])
  const [ok, setOk] = useState(true)
  const seq = useMemo(() => genBackSeq(index, st.tries, st.len), [index, st.tries, st.len])
  const expect = useMemo(() => [...seq].reverse(), [seq])
  const done = useRef(false)
  const pace = TEST ? Math.max(speed, 0.4) : 1

  useEffect(() => {
    if (phase !== 'show') return
    let k = -1
    const timers: ReturnType<typeof setTimeout>[] = []
    const step = () => {
      k++
      if (k >= seq.length) { setShownDigit(null); setPhase('input'); return }
      setShownDigit(seq[k] as number)
      timers.push(setTimeout(() => { setShownDigit(null); timers.push(setTimeout(step, 200 * pace)) }, BACK_SHOW_MS * pace))
    }
    timers.push(setTimeout(step, 700 * pace))
    return () => timers.forEach(clearTimeout)
  }, [phase, seq, pace])

  useEffect(() => {
    if (phase !== 'result') return
    const t = setTimeout(() => {
      const nx = backStep(st, ok)
      setSt(nx)
      setTaps([])
      if (nx.over) { if (!done.current) { done.current = true; onDone(backResult(nx)) } } else setPhase('show')
    }, 900 * Math.max(pace, 0.4))
    return () => clearTimeout(t)
  }, [phase, st, ok, onDone, pace])

  const tap = (d: number) => {
    if (phase !== 'input') return
    if (taps[taps.length - 1] === d) return // одинаковых цифр подряд не бывает: это случайное второе касание
    const next = [...taps, d]
    const good = expect[taps.length] === d
    setTaps(next)
    if (!good || next.length === expect.length) {
      feedback(good)
      setOk(good)
      setPhase('result')
    }
  }
  return (
    <div className="task center" data-testid="back" data-answer={TEST && phase === 'input' ? expect.join(',') : undefined}>
      <p className="prompt">Цифр: {st.len}. Ошибок: {st.errors} из 2</p>
      <p className="hint" aria-live="polite">{phase === 'show' ? 'Запоминай, пока не нажимай' : phase === 'input' ? 'Теперь нажми, начиная с последней' : ok ? 'Верно' : 'Не так'}</p>
      <div className="digit-show" aria-live="off">{shownDigit ?? ''}</div>
      <p className="digit-taps" aria-label="Нажато">{taps.join(' ')}</p>
      <div className={`digit-pad ${phase === 'show' ? 'wait' : ''}`}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => (
          <button key={d} className="opt" data-digit={d} disabled={phase !== 'input'} onClick={() => tap(d)}>{d}</button>
        ))}
      </div>
    </div>
  )
}
