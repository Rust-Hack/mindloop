import { useRef, useState } from 'react'
import { clockText, isOpened, makePairs, numWord, pairsWord, passedText, recentWords, statusOf } from '../lib/capsule'
import { minskDateKey } from '../lib/daily'
import { dayMonth } from '../lib/dates'
import { glyphName } from '../lib/glyphs'
import { createCapsule, getSave, nowMs, setForecast, TEST, today } from '../state'
import { Glyph } from '../ui/Glyph'
import { Mascot } from '../Mascot'

const DOUBLE_TAP = TEST ? 60 : 450

/** Шаг вызова «Капсула на завтра»: пары листает сам игрок, потом прогноз. Капсула сохраняется сразу после последней пары,
 *  даже если вызов потом не доиграют. Прошлую неоткрытую капсулу без спроса не заменяем. */
export function CapsuleMake({ day, onDone, onSkip }: { day: string; onDone: () => void; /** «Сегодня без капсулы». */ onSkip: () => void }) {
  const save = getSave()
  const made = save.capsule?.day === day ? save.capsule : null // этот вызов капсулу уже собрал: вернулись после выхода
  const [waiting] = useState(() => {
    const c = made ? null : save.capsule
    const k = c ? statusOf(c, nowMs()).kind : 'done'
    return c && (k === 'ready' || k === 'early') ? c : null
  })
  const [phase, setPhase] = useState<'ask' | 'show' | 'forecast'>(made ? 'forecast' : waiting ? 'ask' : 'show')
  const [pairs] = useState(() => made?.pairs ?? makePairs({ day, size: save.capsuleSize, carry: save.carry, recent: recentWords(save.capsules, save.capsule), seed: `${save.capsules.length}` }))
  const [i, setI] = useState(0)
  const pair = pairs[i]
  /** Когда показали эту пару: второе касание подряд не должно пролистнуть следующую. */
  const shownAt = useRef(0)

  if (phase === 'ask' && waiting) {
    const opened = isOpened(waiting)
    const st = statusOf(waiting, nowMs())
    const when = st.kind !== 'early' ? 'Можно открыть её после вызова.' : minskDateKey(new Date(st.from)) === today() ? `Откроется в ${clockText(st.from)}.` : 'Откроется завтра.'
    return (
      <div className="task center" data-testid="capsule-ask">
        <Mascot pose="capsule" size={120} />
        <h2>Прошлая капсула ещё ждёт</h2>
        <p>{dayMonth(waiting.madeOn)} ты запомнил {numWord(waiting.pairs.length)} {pairsWord(waiting.pairs.length)}, {passedText(nowMs() - waiting.madeAt)}. {opened ? 'Ты начал её открывать.' : when}</p>
        <button className="btn" onClick={onDone}>Оставить прошлую</button>
        <button className="btn secondary" onClick={() => setPhase('show')}>Собрать новую вместо неё</button>
      </div>
    )
  }

  if (phase === 'forecast') {
    const choose = (n: number | null) => { setForecast(n); onDone() }
    return (
      <div className="task center" data-testid="capsule-forecast">
        <Mascot pose="capsule" size={128} />
        <h2>Сколько значков вспомнишь завтра?</h2>
        <div className="forecast">
          {Array.from({ length: pairs.length + 1 }, (_, n) => <button key={n} className="opt" data-forecast={n} onClick={() => choose(n)}>{n}</button>)}
        </div>
        <button className="link" onClick={() => choose(null)}>Без прогноза</button>
        <p className="hint">Это догадка для себя: на счёт дня не влияет.</p>
      </div>
    )
  }

  if (!pair) return null
  const last = i + 1 >= pairs.length
  const next = () => {
    if (performance.now() - shownAt.current < DOUBLE_TAP) return
    shownAt.current = performance.now()
    if (!last) { setI(i + 1); return }
    createCapsule(day, pairs)
    setPhase('forecast')
  }
  return (
    <div className="task center" data-testid="capsule-show">
      <p className="prompt">Запомни пару: {i + 1} из {pairs.length}</p>
      <div className="pair-card scene-card" data-testid="pair-card" data-word={pair.word} data-glyph-id={pair.glyph}>
        <span className="pair-word">{pair.word}</span>
        <span className="tile big"><Glyph id={pair.glyph} size={88} /></span>
        <span className="hint">{glyphName(pair.glyph)}</span>
      </div>
      <p className="scene">{pair.story ?? 'Придумай свою сцену: как это связано?'}</p>
      {pair.back && <p className="hint">Эта пара вернулась из прошлой капсулы.</p>}
      <div className="foot">
      <button className="btn" onClick={next}>{last ? 'Запомнил' : 'Дальше'}</button>
      <div className="link-row center">
        {i > 0 && <button className="link" onClick={() => setI(i - 1)}>Прошлая пара</button>}
        {i === 0 && <button className="link" onClick={onSkip}>Сегодня без капсулы</button>}
      </div>
      </div>
    </div>
  )
}
