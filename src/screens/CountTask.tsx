import { useEffect, useMemo, useState } from 'react'
import { genCount } from '../lib/daily'
import { speed } from '../state'
import { feedback } from '../ui/feedback'

export function CountTask({ date, level, rounds, startAt, onAnswer, onDone, quiet }: { quiet?: boolean; date: string; level?: number; rounds?: number; startAt: number; onAnswer: (ok: boolean) => void; onDone: () => void }) {
  const set = useMemo(() => genCount(date, level, rounds), [date, level, rounds])
  const [round, setRound] = useState(startAt)
  const [picked, setPicked] = useState<number | null | undefined>(undefined) // undefined — ещё не ответил, null — время вышло
  const p = set.problems[round]

  useEffect(() => {
    if (picked !== undefined) return
    const t = setTimeout(() => { feedback(false); onAnswer(false); setPicked(null) }, set.seconds * 1000)
    return () => clearTimeout(t)
  }, [picked, round, set.seconds, onAnswer])

  useEffect(() => {
    if (picked === undefined) return
    const t = setTimeout(() => {
      if (round + 1 >= set.problems.length) onDone()
      else { setRound(round + 1); setPicked(undefined) }
    }, 700 * Math.max(speed, 0.2))
    return () => clearTimeout(t)
  }, [picked, round, set.problems.length, onDone])

  if (!p) return null
  const choose = (v: number) => {
    if (picked !== undefined) return
    const ok = v === p.answer
    feedback(ok)
    onAnswer(ok)
    setPicked(v)
  }

  return (
    <div className="task">
      {!quiet && <p className="prompt">{round + 1} из {set.problems.length}</p>}
      <p className="expr" data-testid="expr">{p.terms.map((t, i) => (i ? `${p.ops[i - 1]} ${t}` : `${t}`)).join(' ')} = ?</p>
      <div className="opts2">
        {p.options.map((o) => {
          const cls = picked === undefined ? '' : o === p.answer ? 'good' : o === picked ? 'bad' : ''
          return <button key={o} className={`opt ${cls}`} disabled={picked !== undefined} onClick={() => choose(o)}>{o}</button>
        })}
      </div>
      {picked === null && <p className="hint">Время вышло</p>}
      <div className={`timer ${picked === undefined ? 'run' : ''}`} style={{ animationDuration: `${set.seconds}s` }} key={`${round}-${picked === undefined}`} />
    </div>
  )
}
