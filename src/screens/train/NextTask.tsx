import { useMemo, useState } from 'react'
import { explainNext, genNext, type NextItem } from '../../lib/next'
import { glyphName } from '../../lib/glyphs'
import { speed, TEST } from '../../state'
import { feedback } from '../../ui/feedback'
import { TaskTop } from '../../ui/TaskTop'
import { Glyph } from '../../ui/Glyph'
import { useCountdown } from '../../ui/pause'
import type { TaskProps } from './props'

/** «Что дальше»: ряд чисел или фигур с пропуском в конце; выбери, что идёт следом. Без времени на ответ.
 *  После ошибки — объяснение правила; дальше — по кнопке, чтобы его можно было дочитать. */
export function NextTask({ seed, level, rounds, startAt, onAnswer, onDone, onMiss }: TaskProps & { onMiss?: (it: NextItem, picked: string) => void }) {
  const set = useMemo(() => genNext(seed, level, rounds), [seed, level, rounds])
  const [i, setI] = useState(startAt)
  const [picked, setPicked] = useState<string | null>(null)
  const it = set.items[i]

  const next = () => {
    if (i + 1 >= set.items.length) onDone()
    else { setI(i + 1); setPicked(null) }
  }
  useCountdown(picked !== null && picked === it?.answer, 900 * Math.max(speed, 0.25), i, next)

  if (!it) return null
  const choose = (o: string) => {
    if (picked !== null) return
    const ok = o === it.answer
    feedback(ok)
    onAnswer(ok)
    if (!ok) onMiss?.(it, o)
    setPicked(o)
  }
  const show = (v: string, size: number) => (it.kind === 'num' ? v : <Glyph id={v} size={size} />)
  return (
    <div className="task center" data-testid="next" data-answer={TEST && picked === null ? it.answer : undefined}>
      <TaskTop n={i + 1} of={set.items.length} />
      <p className="prompt">{it.kind === 'num' ? 'Какое число дальше?' : 'Какая фигура дальше?'}</p>
      <ol className="seq" aria-label="Ряд">
        {it.shown.map((v, k) => <li key={k} className={it.kind === 'num' ? 'seq-num' : 'seq-glyph'} aria-label={it.kind === 'glyph' ? glyphName(v) : undefined}>{show(v, 36)}</li>)}
        <li className="seq-gap" aria-label="Пропуск">?</li>
      </ol>
      <div className={it.kind === 'num' ? 'opts2' : 'opts2 glyphs'}>
        {it.options.map((o) => {
          const cls = picked === null ? '' : o === it.answer ? 'good' : o === picked ? 'bad' : ''
          return (
            <button key={o} className={`opt ${it.kind === 'glyph' ? 'glyph-opt' : ''} ${cls}`} data-option={o} disabled={picked !== null} onClick={() => choose(o)} aria-label={it.kind === 'glyph' ? glyphName(o) : undefined}>
              {show(o, 44)}
            </button>
          )
        })}
      </div>
      {/* место под объяснение есть всегда: после ошибки ряд и ответы не сдвигаются */}
      <div className="explain-slot">{picked !== null && picked !== it.answer && (
        <div className="explain" data-testid="next-explain" role="status">
          {/* третья строка у фигур называет ответ — здесь он и так подсвечен */}
          {explainNext(it).slice(0, 2).map((l) => <p key={l}>{l}</p>)}
          <button className="btn" onClick={next}>Понятно, дальше</button>
        </div>
      )}</div>
    </div>
  )
}
