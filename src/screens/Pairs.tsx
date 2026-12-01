import { useEffect, useMemo, useState } from 'react'
import { CONFIG } from '../config'
import { pairQuestion, pairsFor } from '../lib/daily'
import { glyphName } from '../lib/glyphs'
import { speed } from '../state'
import { feedback } from '../ui/feedback'
import { Glyph } from '../ui/Glyph'

/** Показ пар для запоминания: по одной, по 8 секунд. */
export function PairsShow({ date, onDone }: { date: string; onDone: () => void }) {
  const pairs = useMemo(() => pairsFor(date), [date])
  const [i, setI] = useState(0)
  const pair = pairs[i]

  useEffect(() => {
    const t = setTimeout(() => (i + 1 >= pairs.length ? onDone() : setI(i + 1)), CONFIG.pairSeconds * 1000 * speed)
    return () => clearTimeout(t)
  }, [i, pairs.length, onDone])

  if (!pair) return null
  return (
    <div className="task center">
      <p className="prompt">Запомни пару ({i + 1} из {pairs.length}). Завтра спрошу.</p>
      <div className="pair-card" data-testid="pair-card">
        <span className="pair-word">{pair.word}</span>
        <Glyph id={pair.glyph} size={96} />
        <span className="hint">{glyphName(pair.glyph)}</span>
      </div>
      <div className="timer run" style={{ animationDuration: `${CONFIG.pairSeconds * 1000 * speed}ms` }} key={i} />
      <button className="btn secondary" onClick={() => (i + 1 >= pairs.length ? onDone() : setI(i + 1))}>Дальше</button>
    </div>
  )
}

/** Вопросы по парам даты `date`: слово и 6 значков на выбор. */
export function PairsQuiz({ date, indices, title, startAt, onAnswer, onDone }: { date: string; indices: number[]; title: string; startAt: number; onAnswer: (ok: boolean) => void; onDone: () => void }) {
  const [n, setN] = useState(startAt)
  const [picked, setPicked] = useState<string | null>(null)
  const idx = indices[n]
  const q = useMemo(() => (idx === undefined ? null : pairQuestion(date, idx)), [date, idx])

  useEffect(() => {
    if (picked === null) return
    const t = setTimeout(() => {
      if (n + 1 >= indices.length) onDone()
      else { setN(n + 1); setPicked(null) }
    }, 900 * Math.max(speed, 0.3))
    return () => clearTimeout(t)
  }, [picked, n, indices.length, onDone])

  if (!q) return null
  const choose = (g: string) => {
    if (picked !== null) return
    const ok = g === q.answer
    feedback(ok)
    onAnswer(ok)
    setPicked(g)
  }
  return (
    <div className="task center">
      <p className="prompt">{indices.length > 1 ? `${title} (${n + 1} из ${indices.length})` : title}</p>
      <p className="pair-word big" data-testid="quiz-word">{q.word}</p>
      <p className="hint">Какой значок был с этим словом? Вспомни сам, потом выбери.</p>
      <div className="opts3">
        {q.options.map((g) => {
          const cls = picked === null ? '' : g === q.answer ? 'good' : g === picked ? 'bad' : ''
          return (
            <button key={g} className={`opt glyph-opt ${cls}`} data-glyph={g} disabled={picked !== null} onClick={() => choose(g)} aria-label={glyphName(g)}>
              <Glyph id={g} size={44} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
