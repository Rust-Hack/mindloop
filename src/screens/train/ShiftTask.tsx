import { useEffect, useMemo, useState } from 'react'
import { genShift } from '../../lib/shift'
import { glyphName } from '../../lib/glyphs'
import { speed, TEST } from '../../state'
import { feedback } from '../../ui/feedback'
import { Glyph } from '../../ui/Glyph'
import type { TaskProps } from './props'

/** «Смена правил»: правило «по цвету» или «по форме» меняется; нажми образец, который подходит карточке по этому правилу. */
export function ShiftTask({ seed, level, rounds, startAt, onAnswer, onDone }: TaskProps) {
  const set = useMemo(() => genShift(seed, level, rounds), [seed, level, rounds])
  const [i, setI] = useState(startAt)
  const [picked, setPicked] = useState<'left' | 'right' | 'time' | null>(null)
  const c = set.cards[i]

  useEffect(() => {
    if (picked !== null) return
    const t = setTimeout(() => { feedback(false); onAnswer(false); setPicked('time') }, set.seconds * 1000)
    return () => clearTimeout(t)
  }, [picked, i, set.seconds, onAnswer])

  useEffect(() => {
    if (picked === null) return
    const t = setTimeout(() => {
      if (i + 1 >= set.cards.length) onDone()
      else { setI(i + 1); setPicked(null) }
    }, 600 * Math.max(speed, 0.25))
    return () => clearTimeout(t)
  }, [picked, i, set.cards.length, onDone])

  if (!c) return null
  const prev = set.cards[i - 1]
  const changed = !!prev && prev.rule !== c.rule
  const choose = (side: 'left' | 'right') => {
    if (picked !== null) return
    const ok = side === c.answer
    feedback(ok)
    onAnswer(ok)
    setPicked(side)
  }
  const cls = (side: 'left' | 'right') => (picked === null ? '' : side === c.answer ? 'good' : side === picked ? 'bad' : '')
  return (
    <div className="task center" data-testid="shift" data-answer={TEST && picked === null ? c.answer : undefined}>
      <p className="prompt">{i + 1} из {set.cards.length}</p>
      <p className={`rule-pill ${changed ? 'changed' : ''}`} data-testid="shift-rule" aria-live="polite">
        Сейчас по {c.rule === 'color' ? 'цвету' : 'форме'}{changed ? ' — правило сменилось' : ''}
      </p>
      <div className="shift-card"><Glyph id={c.card} size={96} /></div>
      <div className="opts2 shift-opts">
        {(['left', 'right'] as const).map((side) => (
          <button key={side} className={`opt glyph-opt ${cls(side)}`} data-side={side} disabled={picked !== null} onClick={() => choose(side)} aria-label={glyphName(side === 'left' ? c.left : c.right)}>
            <Glyph id={side === 'left' ? c.left : c.right} size={52} />
          </button>
        ))}
      </div>
      {picked === 'time' && <p className="hint">Время вышло</p>}
      <div className={`timer ${picked === null ? 'run' : ''}`} style={{ animationDuration: `${set.seconds}s` }} key={`${i}-${picked === null}`} />
    </div>
  )
}
