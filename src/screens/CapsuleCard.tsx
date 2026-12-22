import { clockText, isOpened, numWord, pairsWord, passedText, statusOf } from '../lib/capsule'
import { minskDateKey } from '../lib/daily'
import { getSave, nowMs, today } from '../state'
import { Mascot } from '../Mascot'
import type { Route } from './Today'

/** «Капсула» на главном экране. Прогноз до ответа не напоминаем. `playLabel` — подпись второй кнопки, если вызов ещё не сыгран. */
export function CapsuleCard({ go, playLabel }: { go: (r: Route) => void; playLabel: string | null }) {
  const c = getSave().capsule
  if (!c) return null
  const now = nowMs()
  const s = statusOf(c, now)
  if (s.kind === 'early') {
    if (minskDateKey(new Date(s.from)) !== today()) return playLabel ? <p className="hint" data-testid="capsule-card">Капсула собрана, откроем её завтра.</p> : null
    return <p className="notice" data-testid="capsule-card">Капсула откроется в {clockText(s.from)}.{playLabel ? ' Вызов можно сыграть сейчас.' : ''}</p>
  }
  if (s.kind === 'old') return playLabel ? <p className="hint" data-testid="capsule-card">Прошлая капсула ждала больше недели. В вызове соберём новую.</p> : null
  const begun = isOpened(c)
  const left = c.pairs.length - c.answers.length
  return (
    <section className="capsule-card scene-card" data-testid="capsule-card" aria-labelledby="capsule-title">
      <div className="hero-top">
      <div>
      <h2 id="capsule-title">{begun ? 'Капсула открыта' : 'Капсула готова'}</h2>
      <p>{begun ? (left > 0 ? `Осталось пар: ${left}.` : 'Все ответы есть, посмотри итог.') : `${numWord(c.pairs.length, true)} ${pairsWord(c.pairs.length)}, ${passedText(now - c.madeAt)}.`}</p>
      </div>
      <Mascot pose="capsule" size={112} className="float" />
      </div>
      <button className="btn play-btn" onClick={() => go('capsule')}>{begun ? 'Продолжить капсулу' : 'Открыть капсулу'}</button>
      {playLabel && <button className="btn secondary" onClick={() => go('challenge')}>{playLabel}</button>}
    </section>
  )
}
