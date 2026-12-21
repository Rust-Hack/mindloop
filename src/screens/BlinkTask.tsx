import { useEffect, useMemo, useRef, useState } from 'react'
import type { RunningGame } from '../game/blink'
import { genBlink } from '../lib/daily'
import { TEST, speed } from '../state'
import { LoadFailed } from '../ui/LoadFailed'
import { feedback } from '../ui/feedback'
import { isPaused, usePaused } from '../ui/pause'

/** Касание засчитываем не дальше 32 точек от кружка — только там, где задан `strict` (подбор уровня). */
const TAP_RADIUS = 32

export function BlinkTask({ date, level, rounds, startAt, onAnswer, onDone, strict = false, onReady }: { strict?: boolean; /** Сцена загрузилась, пошёл первый показ. */ onReady?: () => void; date: string; level?: number; rounds?: number; startAt: number; onAnswer: (ok: boolean) => void; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [tries, setTries] = useState(0)
  const set = useMemo(() => genBlink(date, level, rounds), [date, level, rounds])
  const game = useRef<RunningGame | null>(null)
  const start = useRef(startAt) // только с какой попытки начали; дальше ход ведёт сама сцена
  const done = useRef(onDone)
  const answer = useRef(onAnswer)
  const ready = useRef(onReady)
  useEffect(() => { done.current = onDone; answer.current = onAnswer; ready.current = onReady })
  const paused = usePaused()

  useEffect(() => {
    let cancelled = false
    // Phaser грузится только здесь, когда дошли до «Где мигнуло», а не на главном экране.
    import('../game/blink').then((m) => {
      if (cancelled || !box.current) return
      game.current = m.startBlink(box.current, set, {
        startRound: start.current,
        onAnswer: (ok) => { feedback(ok); answer.current(ok) },
        pace: Math.max(speed, 0.2),
        onDone: () => done.current(),
        ...(strict ? { tapRadius: TAP_RADIUS } : {}),
        ...(TEST ? { testTarget: (p: { x: number; y: number } | null) => { if (window.mindloop) window.mindloop.blinkTarget = p } } : {}),
      })
      game.current.hold(isPaused())
      setState('ready')
      ready.current?.()
    }, () => { if (!cancelled) setState('failed') })
    return () => {
      cancelled = true
      game.current?.destroy()
      game.current = null
      if (window.mindloop) window.mindloop.blinkTarget = null
    }
  }, [set, tries, strict])

  useEffect(() => { game.current?.hold(paused) }, [paused])

  if (state === 'failed') return <LoadFailed tries={tries} onRetry={() => { setState('loading'); setTries(tries + 1) }} />
  return (
    <div className="stage" ref={box} data-testid="stage">
      {state === 'loading' && <p className="hint">Загружаю…</p>}
    </div>
  )
}
