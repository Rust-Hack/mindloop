import { useState } from 'react'
import { tomorrowText } from '../lib/capsule'
import { solveCount } from '../lib/explain'
import { missToReview, type Miss } from '../lib/misses'
import { TASKS, poseFor, chatText, dayShare, emojiFor, dayTotal, partsLine, streakInfo, type DayRecord } from '../lib/score'
import { shortDate } from '../lib/dates'
import { gameLink } from '../lib/friends'
import { sameLevel } from '../lib/series'
import { Mascot } from '../Mascot'
import { getSave, TEST, today } from '../state'
import { share } from '../telegram'

function warmLine(s: number | null): string {
  if (s === null) return ''
  if (s >= 0.85) return 'Хороший день. Покажи друзьям, у кого как.'
  if (s >= 0.6) return 'Неплохо. Завтра будет новый набор.'
  return 'Бывает. Завтра будет новый набор.'
}

/** Одна подсказка по дню: пример, который можно разобрать, иначе — приём для самого слабого задания. */
const TIPS = { find: 'Места: попробуй сначала запомнить верхний ряд, потом нижний.', blink: 'Внимание: смотри на точку в центре, вспышку у края заметишь и так.' }
function tipFor(day: DayRecord): string {
  const weak = (['find', 'blink'] as const).map((id) => ({ id, r: day.tasks[id] })).filter((x) => x.r && x.r.correct < x.r.total * 0.75).sort((a, b) => (a.r?.correct ?? 0) / (a.r?.total ?? 1) - (b.r?.correct ?? 0) / (b.r?.total ?? 1))[0]
  return weak ? TIPS[weak.id] : ''
}

export function Summary({ day, onReview }: { day: DayRecord; onReview: (m: Miss) => void }) {
  const [status, setStatus] = useState<'' | 'copy' | 'none'>('')
  const info = streakInfo(Object.keys(getSave().days), day.date)
  const link = gameLink() // результат — без приглашения в друзья: оно отдельно, в «Друзьях»
  const text = `${chatText(day, info.current)}\nСыграть тоже:`
  const mine = dayShare(day)
  // сравниваем только с прошлым днём такой же сложности, а не с любым вчерашним
  const same = sameLevel(Object.values(getSave().days), dayTotal, day.date)
  const total = dayTotal(day)
  const was = same ? dayTotal(getSave().days[same.from.date] as DayRecord) : null
  const pose = poseFor(mine)
  const miss = missToReview(getSave().misses, day.date, 1, 'day')
  const tip = miss?.count ? `${miss.late ? 'На счёте вышло время. ' : ''}${solveCount(miss.count).short}.` : tipFor(day) || warmLine(mine)
  const c = getSave().capsule
  const tomorrow = c && c.madeOn === today() && c.answers.length === 0 ? tomorrowText(c) : ''

  const send = async () => {
    if (TEST && window.mindloop) window.mindloop.share.last = `${text} ${link}`
    const how = await share(link, text)
    setStatus(how === 'copy' ? 'copy' : how === 'none' ? 'none' : '')
  }

  return (
    <section className="summary" data-testid="summary">
      <div className="result-card compact">
        {pose && <Mascot pose={pose} size={80} className="mascot-result" />}
        <p className="sq-row" aria-label="Квадраты дня">
          {TASKS.map((t) => <span key={t.id} className="sq-big" title={t.title}>{emojiFor(day.tasks[t.id])}</span>)}
          {day.yesterday && <span className="sq-big" title="Вчерашнее">{emojiFor(day.yesterday)}</span>}
        </p>
        {total && <p className="vs" data-testid="day-total"><b>{total.correct} из {total.total}</b></p>}
        <p data-testid="day-parts">{partsLine(day)}</p>
        {same && was && <p className="hint">{shortDate(same.from.date)}, такая же сложность: {was.correct} из {was.total}</p>}
        <p className="warm" data-testid="day-tip">{tip}</p>
        {miss && <button className="btn secondary" data-testid="review-start" onClick={() => onReview(miss)}>Попробовать похожий пример</button>}
        {tomorrow && <p className="tomorrow" data-testid="capsule-tomorrow">{tomorrow}</p>}
      </div>
      <button className="btn" onClick={() => void send()}>Поделиться результатом</button>
      <p className="hint status" role="status">{status === 'copy' ? 'Скопировал, вставь в чат' : ''}</p>
      {(status === 'none') && <pre className="chat" data-testid="chat-text">{text} {link}</pre>}
    </section>
  )
}
