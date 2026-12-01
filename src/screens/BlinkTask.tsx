import { useEffect, useMemo, useRef, useState } from 'react'
import { genBlink } from '../lib/daily'
import { TEST, speed } from '../state'
import { feedback } from '../ui/feedback'

export function BlinkTask({ date, level, rounds, startAt, onAnswer, onDone }: { date: string; level?: number; rounds?: number; startAt: number; onAnswer: (ok: boolean) => void; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(true)
  const set = useMemo(() => genBlink(date, level, rounds), [date, level, rounds])
  const done = useRef(onDone)
  done.current = onDone
  const start = useRef(startAt) // только с какой попытки начали; дальше ход ведёт сама сцена
  const answer = useRef(onAnswer)
  answer.current = onAnswer

  useEffect(() => {
    let game: { destroy(): void } | null = null
    let cancelled = false
    // Phaser грузится только здесь, когда дошли до «Где мигнуло», а не на главном экране.
    void import('../game/blink').then((m) => {
      if (cancelled || !box.current) return
      game = m.startBlink(box.current, set, {
        startRound: start.current,
        onAnswer: (ok) => { feedback(ok); answer.current(ok) },
        pace: Math.max(speed, 0.2),
        onDone: () => done.current(),
        ...(TEST ? { testTarget: (p: { x: number; y: number } | null) => { if (window.mindloop) window.mindloop.blinkTarget = p } } : {}),
      })
      setLoading(false)
    })
    return () => {
      cancelled = true
      game?.destroy()
      if (window.mindloop) window.mindloop.blinkTarget = null
    }
  }, [set])

  return (
    <div className="stage" ref={box} data-testid="stage">
      {loading && <p className="hint">Загружаю…</p>}
    </div>
  )
}
