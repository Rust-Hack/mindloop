import { useState } from 'react'
import { answerPair, askHint, carryFrom, CAPSULE, hintOptions, isDone, outcomeOf, partText, passedText, readyForBig, resultLine, type Capsule, type CapsuleDone, type Outcome } from '../lib/capsule'
import { dayMonth } from '../lib/dates'
import { COLORS, SHAPES, colorName, glyphName, shapeName, type Color, type Shape } from '../lib/glyphs'
import { Mascot } from '../Mascot'
import { closeCapsule, getSave, nowMs, openCapsule, patch, setCapsule } from '../state'
import { feedback } from '../ui/feedback'
import { Glyph, ShapeMark } from '../ui/Glyph'
import { CapsuleArt } from '../ui/Scene'
import { Head } from '../ui/Head'

const VERDICT: Record<Outcome, string> = { built: 'Точно!', hinted: 'Узнал верно!', missed: 'Вот эта пара' }
const STATUS: Record<Outcome, string> = { built: 'собрал сам', hinted: 'узнал с подсказкой', missed: 'пока не получилось' }

/** Сборка значка: форма и цвет выбираются по отдельности, потом «Проверить». Без времени. */
interface Pick { shape: Shape | null; color: Color | null }
const NOTHING: Pick = { shape: null, color: null }
function Build({ pick: { shape, color }, onPick, onCheck, onHint }: { pick: Pick; onPick: (p: Pick) => void; onCheck: (g: string) => void; onHint: () => void }) {
  return (
    <>
      <p className="build-name" aria-hidden="true">Форма</p>
      <div className="build-row shapes" role="group" aria-label="Форма">
        {SHAPES.map((s) => <button key={s} className="opt" data-shape={s} aria-pressed={shape === s} aria-label={shapeName(s)} onClick={() => onPick({ shape: s, color })}><ShapeMark shape={s} size={32} /></button>)}
      </div>
      <p className="build-name" aria-hidden="true">Цвет</p>
      <div className="build-row colors" role="group" aria-label="Цвет">
        {COLORS.map((c) => <button key={c} className="opt" data-color={c} aria-pressed={color === c} aria-label={colorName(c)} onClick={() => onPick({ shape, color: c })}><Glyph id={`${shape ?? 'circle'}-${c}`} size={32} /></button>)}
      </div>
      <div className="foot">
      <button className="btn" disabled={!shape || !color} onClick={() => onCheck(`${shape}-${color}`)}>Проверить</button>
      <button className="link" onClick={onHint}>Показать варианты</button>
      </div>
    </>
  )
}

interface Closed { sum: CapsuleDone; cap: Capsule; back: string | null }
const close = (cap: Capsule): Closed => ({ sum: closeCapsule(cap), cap, back: carryFrom(cap)?.word ?? null })

/** Капсула в другой день: сначала только слово, потом сборка значка или варианты. Каждое действие сохраняется сразу,
 *  а последний ответ сразу кладёт капсулу в историю: экран «Итог» её только показывает. */
export function CapsuleOpen({ onExit, onPlay }: { onExit: () => void; onPlay?: (() => void) | undefined }) {
  const [c, setC] = useState<Capsule | null>(() => openCapsule())
  const [building, setBuilding] = useState(false)
  const [pick, setPick] = useState(NOTHING)
  /** Номер пары, ответ на которую сейчас показываем. */
  const [shown, setShown] = useState<number | null>(null)
  // Вышли на последнем ответе — при возврате сразу итог.
  const [done, setDone] = useState<Closed | null>(() => (c && isDone(c) ? close(c) : null))

  const save = (n: Capsule) => { setC(n); setCapsule(n) }

  if (done) {
    const { sum, cap, back } = done
    const s = getSave()
    const offer = s.capsuleSize === CAPSULE.size && !s.capsuleAsked && readyForBig(s.capsules)
    return (
      <main className="screen" data-testid="capsule-result">
        <div className="score scene-card">
          <Mascot pose={sum.built === sum.size ? 'win' : sum.built + sum.hinted > 0 ? 'capsule' : 'oops'} size={96} className="mascot-result" />
          <div>
            <h2>Собрал сам</h2>
            <p className="total" data-testid="capsule-built">{sum.built} из {sum.size}</p>
          </div>
        </div>
        {resultLine(sum) && <p data-testid="capsule-line">{resultLine(sum)}</p>}
        <p className="hint">Капсула от {dayMonth(sum.day)} · {passedText(sum.hours * 3_600_000)}</p>
        <ul className="rows capsule-rows">
          {cap.pairs.map((p, i) => {
            const a = cap.answers[i]
            const o = a ? outcomeOf(p, a) : 'missed'
            return <li key={p.word} data-outcome={o}><Glyph id={p.glyph} size={36} /><b>{p.word}</b><span>{STATUS[o]}</span></li>
          })}
        </ul>
        {back && <p className="hint">В следующую капсулу вернётся «{back}».</p>}
        {offer && (
          <div className="notice" data-testid="capsule-offer">
            <p>Три капсулы подряд почти без ошибок. Хочешь по пять пар?</p>
            <div className="duo2">
              <button className="btn" onClick={() => { patch({ capsuleSize: CAPSULE.bigSize, capsuleAsked: true }); setDone({ ...done }) }}>По пять</button>
              <button className="btn secondary" onClick={() => { patch({ capsuleAsked: true }); setDone({ ...done }) }}>Оставить три</button>
            </div>
          </div>
        )}
        {s.capsuleSize === CAPSULE.bigSize && <button className="link" onClick={() => { patch({ capsuleSize: CAPSULE.size }); setDone({ ...done }) }}>Вернуть три пары вместо пяти</button>}
        <div className="foot">
        {onPlay && <button className="btn" onClick={onPlay}>К вызову дня</button>}
        <button className={onPlay ? 'btn secondary' : 'btn'} onClick={onExit}>На главный экран</button>
        </div>
      </main>
    )
  }
  if (!c) {
    return (
      <main className="screen">
        <Head label="Капсула" onBack={onExit} />
        <p className="notice">Капсулы пока нет. Она появится в вызове дня.</p>
      </main>
    )
  }

  const i = shown ?? Math.min(c.answers.length, c.pairs.length - 1)
  const pair = c.pairs[i]
  if (!pair) return null
  const answer = (g: string | null) => {
    const n = answerPair(c, i, g, nowMs())
    feedback(g === pair.glyph)
    setShown(i)
    setBuilding(false)
    setPick(NOTHING)
    save(n)
  }
  const next = () => { setShown(null); if (isDone(c)) setDone(close(c)) }
  const a = shown === null ? undefined : c.answers[shown]
  const part = a ? partText(pair, a.glyph) : ''
  const picking = building && !c.hintNow
  const line = a ? VERDICT[outcomeOf(pair, a)] : c.hintNow ? 'Какой значок был у этого слова?' : picking ? 'Собери значок по памяти' : 'Представь значок. Какой он был?'

  return (
    <main className="screen play" data-testid="capsule-open" data-word={pair.word}>
      <Head label={`Капсула · пара ${i + 1} из ${c.pairs.length}`} onBack={onExit} text="Выйти" />
      <ol className="steps" aria-label={`Пара ${i + 1} из ${c.pairs.length}`}>{c.pairs.map((p, k) => <li key={p.word} className={k < i ? 'done' : k === i ? 'now' : ''} />)}</ol>
      {/* Слово, строка под ним и капсула стоят на одном месте на всех шагах: меняется только то, что ниже. */}
      <div className="task center recall" data-testid={a ? 'capsule-verdict' : undefined}>
        <p className="pair-word big" data-testid="capsule-word">{pair.word}</p>
        <p className={a ? 'recall-line verdict' : 'recall-line'} role="status">{line}</p>
        <div className="build-preview" data-testid={picking && !a ? 'build-preview' : undefined}>
          {a ? <CapsuleArt glyph={pair.glyph} />
            : picking && pick.shape && pick.color ? <CapsuleArt glyph={`${pick.shape}-${pick.color}`} />
            : picking && (pick.shape || pick.color) ? <CapsuleArt>{pick.shape ? 'Теперь цвет' : 'Теперь форма'}</CapsuleArt>
            : <CapsuleArt><span aria-hidden="true">?</span></CapsuleArt>}
        </div>
        {a ? (
          <>
            <p className="hint">{glyphName(pair.glyph)}</p>
            {part && a.glyph && <p>Твой ответ — {glyphName(a.glyph)}. {part}</p>}
            {!part && a.glyph && a.glyph !== pair.glyph && <p>Твой ответ — {glyphName(a.glyph)}.</p>}
            {pair.story && <p className="scene">{pair.story}</p>}
            <div className="foot"><button className="btn" onClick={next}>{isDone(c) ? 'Итог' : 'Дальше'}</button></div>
          </>
        ) : c.hintNow ? (
          <>
            <div className="opts3" data-testid="capsule-options">
              {hintOptions(c, i).map((g) => <button key={g} className="opt glyph-opt" data-glyph={g} aria-label={glyphName(g)} onClick={() => answer(g)}><Glyph id={g} size={44} /></button>)}
            </div>
            <button className="link" onClick={() => answer(null)}>Не помню</button>
          </>
        ) : picking ? (
          <Build pick={pick} onPick={setPick} onCheck={answer} onHint={() => save(askHint(c))} />
        ) : (
          <>
            <p className="hint">Не спеши, время не идёт.</p>
            <div className="foot">
            <button className="btn" onClick={() => setBuilding(true)}>Собрать значок</button>
            <button className="btn secondary" onClick={() => save(askHint(c))}>Показать варианты</button>
            <button className="link" onClick={() => answer(null)}>Не помню</button>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
