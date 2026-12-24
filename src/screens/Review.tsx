import { useEffect, useState } from 'react'
import { COUNT_GEN } from '../lib/daily'
import { TRICK_TITLE, exprOf, onlyTens, similarCount, similarNext, solveCount } from '../lib/explain'
import { glyphName } from '../lib/glyphs'
import type { Miss } from '../lib/misses'
import { explainNext, type NextItem } from '../lib/next'
import { Mascot } from '../Mascot'
import { act } from '../lib/pilot'
import { reviewed, reviewOpened, TEST, track } from '../state'
import { feedback } from '../ui/feedback'
import { Glyph } from '../ui/Glyph'
import { Head } from '../ui/Head'

/** Одинаковый вид для примера на счёт и для ряда. */
interface Task { expr: string | null; row: NextItem | null; options: string[]; answer: string; title: string; lines: string[] }
const fromCount = (p: NonNullable<Miss['count']>): Task => { const s = solveCount(p); return { expr: exprOf(p), row: null, options: p.options.map(String), answer: String(p.answer), title: TRICK_TITLE[s.trick], lines: s.lines } }
const fromNext = (it: NextItem): Task => ({ expr: null, row: it, options: it.options, answer: it.answer, title: 'Найди, что повторяется', lines: explainNext(it).slice(0, 2) }) // третья строка называет ответ, а он уже стоит в ряду

function Question({ t, solved }: { t: Task; solved: boolean }) {
  if (t.expr) return <p className={t.expr.split(' ').length > 5 ? 'expr long' : 'expr'} data-testid="review-expr">{t.expr} = {solved ? t.answer : '?'}</p>
  const it = t.row as NextItem
  const show = (v: string) => (it.kind === 'num' ? v : <Glyph id={v} size={36} />)
  const cls = it.kind === 'num' ? 'seq-num' : 'seq-glyph'
  return (
    <ol className="seq" aria-label="Ряд">
      {it.shown.map((v, k) => <li key={k} className={cls}>{show(v)}</li>)}
      {solved ? <li className={cls}>{show(t.answer)}</li> : <li className="seq-gap" aria-label="Пропуск">?</li>}
    </ol>
  )
}
const Why = ({ t, tens }: { t: Task; tens: boolean }) => (
  <div className="explain" data-testid="review-why" role="status">
    {tens && <p data-testid="review-tens">Последняя цифра совпала. Проверим десятки.</p>}
    <b>{t.title}</b>
    {t.lines.map((l) => <p key={l}>{l}</p>)}
  </div>
)

/** «Разобрать ошибку»: приём на своей ошибке и три новых похожих примера. Без времени, без зачёта и без уровня. */
export function Review({ miss, back, onExit }: { miss: Miss; /** Куда вернёмся: «К тренировке», «К моему пути», «К итогу». */ back: string; onExit: () => void }) {
  const [own] = useState<Task>(() => (miss.count ? fromCount(miss.count) : fromNext(miss.next as NextItem)))
  const [list] = useState<Task[]>(() => (miss.count ? similarCount(miss.count, miss.level, miss.id, 3, miss.from === 'train' ? (miss.gen ?? COUNT_GEN) : 1).map(fromCount) : similarNext(miss.next as NextItem, miss.level, miss.id).map(fromNext)))
  const [i, setI] = useState(-1) // −1 — своя ошибка, дальше новые примеры
  const [picked, setPicked] = useState<string | null>(null)
  const [right, setRight] = useState(0)
  useEffect(() => reviewOpened(miss.id), [miss.id])

  if (i >= list.length) {
    return (
      <main className="screen howto" data-testid="review-done">
        <Mascot pose={right > 0 ? 'wink' : 'oops'} size={80} className="mascot-result" />
        <h2>Верно {right} из {list.length}</h2>
        <p className="lead small">{own.title}: этот приём пригодится и в следующий раз.</p>
        <p className="hint">В зачёт и в уровень это не идёт.</p>
        <div className="foot"><button className="btn" data-testid="review-back" onClick={onExit}>{back}</button></div>
      </main>
    )
  }

  const t = i < 0 ? own : (list[i] as Task)
  const glyphs = t.row?.kind === 'glyph'
  const choose = (o: string) => {
    if (picked !== null) return
    const ok = o === t.answer
    feedback(ok)
    if (ok) setRight(right + 1)
    setPicked(o)
    track(act)
  }
  const tens = (x: string | null): boolean => miss.from === 'train' && t.expr !== null && x !== null && onlyTens(Number(t.answer), Number(x))
  const next = () => { if (i + 1 >= list.length) reviewed(miss.id); setI(i + 1); setPicked(null) }
  const yours = miss.late ? 'Сейчас таймера нет, можно не спешить.' : miss.picked ? `Твой ответ: ${glyphs ? glyphName(miss.picked) : miss.picked}.` : ''

  return (
    <main className="screen play review" data-testid="review">
      <Head label="Разобрать ошибку" onBack={onExit} text="Выйти" />
      <div className={i < 0 ? 'task center' : 'task center review-ask'} data-testid="review-q" data-answer={TEST && i >= 0 && picked === null ? t.answer : undefined}>
        <p className="prompt">{i < 0 ? (miss.late ? 'Здесь не хватило времени' : 'Вот где ошибка') : `Похожий пример ${i + 1} из ${list.length}`}</p>
        <Question t={t} solved={i < 0 || picked !== null} />
        {i < 0 ? (
          <>
            {yours && <p className="hint">{yours}</p>}
            <Why t={t} tens={!miss.late && tens(miss.picked)} />
            <div className="foot"><button className="btn" onClick={next}>Попробовать похожий</button></div>
          </>
        ) : (
          <>
            <div className={glyphs ? 'opts2 glyphs' : 'opts2'}>
              {t.options.map((o) => (
                <button key={o} className={`opt ${glyphs ? 'glyph-opt' : ''} ${picked === null ? '' : o === t.answer ? 'good' : o === picked ? 'bad' : ''}`} data-option={o} disabled={picked !== null} aria-label={glyphs ? glyphName(o) : undefined} onClick={() => choose(o)}>
                  {glyphs ? <Glyph id={o} size={44} /> : o}
                </button>
              ))}
            </div>
            {picked !== null && picked !== t.answer && <Why t={t} tens={tens(picked)} />}
            {picked !== null && <div className="foot"><button className="btn" onClick={next}>{i + 1 >= list.length ? 'Итог' : 'Дальше'}</button></div>}
          </>
        )}
      </div>
    </main>
  )
}
