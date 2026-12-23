import { useEffect, useMemo, useRef, useState } from 'react'
import { RULE_BOARDS, genRule, scoreBoard, scoreRule, type RuleBoardOutcome } from '../../lib/probe'
import { glyphName } from '../../lib/glyphs'
import type { RuleResult } from '../../lib/trainTypes'
import { TEST } from '../../state'
import { Glyph } from '../../ui/Glyph'

/** «Найди по правилу» (замер): среди 24 значков отметь все нужные, потом «Готово». Пять досок, условия всегда одни. */
export function RuleFindTask({ index, boards, onDone }: { index: number; boards?: number; onDone: (r: RuleResult) => void }) {
  const set = useMemo(() => genRule(index, boards ?? RULE_BOARDS), [index, boards])
  const [b, setB] = useState(0)
  const [picked, setPicked] = useState<number[]>([])
  const outs = useRef<RuleBoardOutcome[]>([])
  const t0 = useRef(0)
  useEffect(() => { t0.current = performance.now() }, [])
  const board = set.boards[b]
  if (!board) return null
  const toggle = (i: number) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))
  const ready = () => {
    if (picked.length === 0) return // нужные значки есть на каждой доске; второе нажатие не сдаёт новую доску пустой
    outs.current.push(scoreBoard(board, picked, performance.now() - t0.current))
    if (b + 1 >= set.boards.length) onDone(scoreRule(outs.current))
    else { setB(b + 1); setPicked([]); t0.current = performance.now() }
  }
  return (
    <div className="task center" data-testid="rulefind">
      <p className="prompt"><span>Доска {b + 1} из {set.boards.length}. Найди все</span><span className="rule-target" role="img" aria-label={glyphName(set.target)}><Glyph id={set.target} size={28} /></span></p>
      <div className="rule-grid">
        {board.cells.map((g, i) => (
          <button key={i} className={`rule-cell ${picked.includes(i) ? 'on' : ''}`} aria-pressed={picked.includes(i)} data-target={TEST ? (board.targets.includes(i) ? '1' : '0') : undefined} onClick={() => toggle(i)} aria-label={`${glyphName(g)}, клетка ${i + 1}`}>
            <Glyph id={g} size={34} />
          </button>
        ))}
      </div>
      <button className="btn" disabled={picked.length === 0} onClick={ready}>Готово</button>
    </div>
  )
}
