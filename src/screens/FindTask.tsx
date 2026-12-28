import { useMemo, useState } from 'react'
import { genFind, withSwap, type Swap } from '../lib/daily'
import { levelForDate } from '../lib/difficulty'
import { glyphName } from '../lib/glyphs'
import { speed, TEST } from '../state'
import { feedback } from '../ui/feedback'
import { Glyph } from '../ui/Glyph'
import { useCountdown } from '../ui/pause'
import { TaskTop } from '../ui/TaskTop'

type Phase = 'show' | 'ask' | 'result'

export function FindTask({ date, level, rounds, startAt, onAnswer, onDone, swap, warm = false }: { /** Вызов дня: первые раунды легче. */ warm?: boolean; swap?: Swap | undefined; date: string; level?: number; rounds?: number; startAt: number; onAnswer: (ok: boolean) => void; onDone: () => void }) {
  const set = useMemo(() => {
    const s = genFind(date, level, rounds, warm)
    return { ...s, rounds: withSwap(s.rounds, swap, (x) => genFind(x, level ?? levelForDate(date), rounds, warm).rounds, date) }
  }, [date, level, rounds, swap, warm])
  const [round, setRound] = useState(startAt)
  const [phase, setPhase] = useState<Phase>('show')
  const [picked, setPicked] = useState(-1)
  const r = set.rounds[round]

  useCountdown(phase === 'show', set.showMs * speed, round, () => setPhase('ask'))
  useCountdown(phase === 'result', 800 * Math.max(speed, 0.3), round, () => {
    if (round + 1 >= set.rounds.length) onDone()
    else { setRound(round + 1); setPicked(-1); setPhase('show') }
  })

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
    <div className="task task-find">
      <TaskTop n={round + 1} of={set.rounds.length} timer={{ on: phase === 'show', ms: set.showMs * speed, key: `${round}-${phase === 'show'}` }} />
      <p className="prompt" aria-live="polite">
        {phase === 'show' ? 'Запомни, где что стоит' : <><span>Где был этот значок?</span><span className="ask-glyph" role="img" aria-label={glyphName(r.ask)}><Glyph id={r.ask} size={36} /></span></>}
      </p>
      <div
        key={round /* новое поле без следа прошлого ответа: иначе зелёная клетка тает уже поверх новых значков */}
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
    </div>
  )
}
