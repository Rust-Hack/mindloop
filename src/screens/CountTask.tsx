import { useMemo, useState } from 'react'
import { genCount, withSwap, type CountGen, type CountProblem, type Swap } from '../lib/daily'
import { levelForDate } from '../lib/difficulty'
import { speed } from '../state'
import { feedback } from '../ui/feedback'
import { useCountdown } from '../ui/pause'
import { TaskTop } from '../ui/TaskTop'

export function CountTask({ date, level, rounds, startAt, onAnswer, onDone, onMiss, quiet, gen, swap }: { swap?: Swap | undefined; quiet?: boolean; /** Вид вариантов; без него — как в вызове дня. */ gen?: CountGen; /** Неверный ответ или время вышло (picked = null): пример можно разобрать. */ onMiss?: (p: CountProblem, picked: number | null) => void; date: string; level?: number; rounds?: number; startAt: number; onAnswer: (ok: boolean) => void; onDone: () => void }) {
  const set = useMemo(() => {
    const s = genCount(date, level, rounds, gen)
    return { ...s, problems: withSwap(s.problems, swap, (x) => genCount(x, level ?? levelForDate(date), rounds, gen).problems, date) }
  }, [date, level, rounds, gen, swap])
  const [round, setRound] = useState(startAt)
  const [picked, setPicked] = useState<number | null | undefined>(undefined) // undefined — ещё не ответил, null — время вышло
  const p = set.problems[round]
  const long = set.problems.some((x) => x.terms.length > 3) // размер один на весь подход, чтобы пример не менялся от ответа к ответу

  useCountdown(picked === undefined, set.seconds * 1000, round, () => { feedback(false); onAnswer(false); if (p) onMiss?.(p, null); setPicked(null) })
  useCountdown(picked !== undefined, 700 * Math.max(speed, 0.2), round, () => {
    if (round + 1 >= set.problems.length) onDone()
    else { setRound(round + 1); setPicked(undefined) }
  })

  if (!p) return null
  const choose = (v: number) => {
    if (picked !== undefined) return
    const ok = v === p.answer
    feedback(ok)
    onAnswer(ok)
    if (!ok) onMiss?.(p, v)
    setPicked(v)
  }

  return (
    <div className="task count">
      {quiet ? <div key={`${round}-${picked === undefined}`} className={`timer ${picked === undefined ? 'run' : ''}`} style={{ animationDuration: `${set.seconds}s` }} />
        : <TaskTop n={round + 1} of={set.problems.length} timer={{ on: picked === undefined, ms: set.seconds * 1000, key: `${round}-${picked === undefined}` }} />}
      <p className={long ? 'expr long' : 'expr'} data-testid="expr">{p.terms.map((t, i) => (i ? `${p.ops[i - 1]} ${t}` : `${t}`)).join(' ')} = ?</p>
      <p className="hint late" role="status">{picked === null ? 'Время вышло' : ''}</p>
      <div className="opts2">
        {p.options.map((o) => {
          const cls = picked === undefined ? '' : o === p.answer ? 'good' : o === picked ? 'bad' : ''
          return <button key={o} className={`opt ${cls}`} disabled={picked !== undefined} onClick={() => choose(o)}>{o}</button>
        })}
      </div>
    </div>
  )
}
