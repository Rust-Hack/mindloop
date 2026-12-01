import { useEffect, useMemo, useState } from 'react'
import { genFind } from '../lib/daily'
import { glyphName } from '../lib/glyphs'
import { speed, TEST } from '../state'
import { feedback } from '../ui/feedback'
import { Glyph } from '../ui/Glyph'

type Phase = 'show' | 'ask' | 'result'

export function FindTask({ date, level, rounds, startAt, onAnswer, onDone }: { date: string; level?: number; rounds?: number; startAt: number; onAnswer: (ok: boolean) => void; onDone: () => void }) {
  const set = useMemo(() => genFind(date, level, rounds), [date, level, rounds])
  const [round, setRound] = useState(startAt)
  const [phase, setPhase] = useState<Phase>('show')
  const [picked, setPicked] = useState(-1)
  const r = set.rounds[round]

  useEffect(() => {
    if (phase !== 'show') return
    const t = setTimeout(() => setPhase('ask'), set.showMs * speed)
    return () => clearTimeout(t)
  }, [phase, round, set.showMs])

  useEffect(() => {
    if (phase !== 'result') return
    const t = setTimeout(() => {
      if (round + 1 >= set.rounds.length) onDone()
      else { setRound(round + 1); setPicked(-1); setPhase('show') }
    }, 800 * Math.max(speed, 0.3))
    return () => clearTimeout(t)
  }, [phase, round, set.rounds.length, onDone])

  if (!r) return null
  const choose = (i: number) => {
    if (phase !== 'ask') return
    const ok = i === r.answer
    feedback(ok)
    onAnswer(ok)
    setPicked(i)
    setPhase('result')
  }

  return (
    <div className="task">
      <p className="prompt" aria-live="polite">
        {phase === 'show' ? 'Запоминай, где что стоит' : <><span>Где был <b>{glyphName(r.ask)}</b>?</span><Glyph id={r.ask} size={32} /></>}
      </p>
      <div
        className="find-grid"
        style={{ gridTemplateColumns: `repeat(${set.grid}, 1fr)` }}
        data-testid="find-grid"
        data-answer={TEST && phase === 'ask' ? r.answer : undefined}
      >
        {r.cells.map((g, i) => {
          const cls = phase === 'result' ? (i === r.answer ? 'good' : i === picked ? 'bad' : '') : ''
          return (
            <button key={i} className={`find-cell ${cls}`} disabled={phase !== 'ask'} onClick={() => choose(i)} aria-label={`Клетка ${i + 1}`}>
              {phase === 'show' && g ? <Glyph id={g} size={set.grid > 3 ? 34 : 44} /> : null}
              {phase === 'result' && i === r.answer ? <Glyph id={r.ask} size={40} /> : null}
            </button>
          )
        })}
      </div>
      <div className={`timer ${phase === 'show' ? 'run' : ''}`} style={{ animationDuration: `${set.showMs * speed}ms` }} key={`${round}-${phase === 'show'}`} />
    </div>
  )
}
