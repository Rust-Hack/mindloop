import { useMemo, useState } from 'react'
import { rngFor, shuffle } from '../lib/daily'
import { ALL_GLYPHS, glyphName } from '../lib/glyphs'
import { TEST } from '../state'
import { feedback } from '../ui/feedback'
import { Glyph } from '../ui/Glyph'

/** Первая проба «Найди на месте»: две фигуры, прячешь их сам, время не идёт. В зачёт не входит и нигде не хранится. */
export function FindTry({ onOk }: { onOk: () => void }) {
  const [n, setN] = useState(0)
  const [hidden, setHidden] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const t = useMemo(() => {
    const r = rngFor(`проба${n}`, 'find-try')
    const [a, b] = shuffle(ALL_GLYPHS, r) as [string, string]
    const [i, j] = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8], r) as [number, number]
    return { at: new Map([[i, a], [j, b]]), ask: a, answer: i }
  }, [n])
  const ok = picked === t.answer
  const show = (k: number) => (!hidden ? t.at.get(k) : picked !== null && k === t.answer ? t.ask : undefined)
  return (
    <main className="screen howto" data-testid="find-try">
      <p className="eyebrow">Проба, без зачёта</p>
      <h2 role="status">{!hidden ? 'Запомни, где они стоят' : picked === null ? 'Где стоял этот значок?' : ok ? 'Верно!' : 'Он стоял здесь'}</h2>
      <div className="try-ask">{hidden && <><Glyph id={t.ask} size={44} /><span>{glyphName(t.ask)}</span></>}</div>
      <div className="find-grid try-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }} data-answer={TEST && hidden && picked === null ? t.answer : undefined}>
        {Array.from({ length: 9 }, (_, k) => {
          const g = show(k)
          const cls = picked === null ? '' : k === t.answer ? 'good' : k === picked ? 'bad' : ''
          return <button key={k} className={`find-cell ${cls}`} disabled={!hidden || picked !== null} aria-label={g ? glyphName(g) : `Клетка ${k + 1}`} onClick={() => { feedback(k === t.answer); setPicked(k) }}>{g && <Glyph id={g} size={48} />}</button>
        })}
      </div>
      <div className="try-foot">
      {!hidden ? <button className="btn" onClick={() => setHidden(true)}>Запомнил, прячь</button>
        : picked !== null && (
          <>
            <button className="btn" onClick={onOk}>Начать задание</button>
            <button className="link" onClick={() => { setN(n + 1); setHidden(false); setPicked(null) }}>Ещё раз</button>
          </>
        )}
      {picked === null && <button className="link" onClick={onOk}>Пропустить пробу</button>}
      </div>
    </main>
  )
}
