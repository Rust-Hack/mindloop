import { useEffect, useMemo, useRef, useState } from 'react'
import { STOP_GAP_MS, STOP_SHOW_MS, genStop, scoreStop, stopPrompt, type StopEvent } from '../../lib/probe'
import type { StopResult } from '../../lib/trainTypes'
import { speed, TEST } from '../../state'
import { Glyph } from '../../ui/Glyph'

/** «Стоп-сигнал» (замер): на зелёный значок жми, на красный — нет; фигуры берутся из пары этого замера. Условия всегда одни: 70 значков по 0,9 с. */
export function StopTask({ index, count, onDone }: { index: number; count?: number; onDone: (r: StopResult) => void }) {
  const set = useMemo(() => genStop(index, count), [index, count])
  const [k, setK] = useState(-1) // номер значка; -1 — до начала
  const [shown, setShown] = useState(false)
  const events = useRef<StopEvent[]>([])
  const t0 = useRef(0)
  const tappedNow = useRef(false)
  const rtRef = useRef(0)
  const pace = TEST ? Math.max(speed, 0.5) : 1
  const finish = useRef(onDone)
  useEffect(() => { finish.current = onDone })

  useEffect(() => {
    if (k < 0) { const t = setTimeout(() => setK(0), 900 * pace); return () => clearTimeout(t) }
    if (k >= set.seq.length) { finish.current(scoreStop(events.current)); return }
    tappedNow.current = false
    const t0id = setTimeout(() => { t0.current = performance.now(); setShown(true) }, 0)
    const t1 = setTimeout(() => {
      events.current.push({ go: set.seq[k] as boolean, tapped: tappedNow.current, ...(tappedNow.current ? { rt: rtRef.current } : {}) })
      setShown(false)
    }, STOP_SHOW_MS * pace)
    const t2 = setTimeout(() => setK(k + 1), (STOP_SHOW_MS + STOP_GAP_MS) * pace)
    return () => { clearTimeout(t0id); clearTimeout(t1); clearTimeout(t2) }
  }, [k, set.seq, pace])

  const tap = () => {
    if (!shown || tappedNow.current) return
    tappedNow.current = true
    rtRef.current = Math.round(performance.now() - t0.current)
  }
  const go = k >= 0 && k < set.seq.length ? (set.seq[k] as boolean) : null
  return (
    <div className="task center" data-testid="stop">
      <p className="prompt">{Math.min(k + 1, set.seq.length)} из {set.seq.length}. {stopPrompt(set.pair)}</p>
      <div className="stop-stage" data-go={TEST && shown && go !== null ? String(go) : undefined} aria-live="off">
        {shown && go !== null ? <Glyph id={go ? set.pair.go : set.pair.stop} size={120} /> : null}
      </div>
      <button className="btn stop-btn" onClick={tap} data-testid="stop-btn">Нажать</button>
    </div>
  )
}
