import { Toast } from '../ui/Toast'
import { useState } from 'react'
import { tomorrowText } from '../lib/capsule'
import { solveCount } from '../lib/explain'
import { missToReview, type Miss } from '../lib/misses'
import { poseFor, chatText, dayShare, dayTotal, streakInfo, type DayRecord } from '../lib/score'
import { addDays, shortDate, weekdayName } from '../lib/dates'
import { WEEKEND_LEVEL, difficultyLabel, levelForDate } from '../lib/difficulty'
import { gameLink } from '../lib/friends'
import { sameLevel } from '../lib/series'
import { Mascot } from '../Mascot'
import { getSave, TEST, today } from '../state'
import { share } from '../telegram'
import { DayResult } from '../ui/DayResult'
import { Burst } from '../ui/Scene'

function warmLine(s: number | null): string {
  if (s === null) return ''
  if (s >= 0.85) return 'Хороший день. Сравни результат с друзьями.'
  if (s >= 0.75) return 'Хорошо: большинство ответов верные.'
  if (s >= 0.6) return 'Неплохо, больше половины верно.'
  return 'Бывает. Завтра попробуешь снова.'
}

/** Одна подсказка по дню: пример, который можно разобрать, иначе — приём для самого слабого задания. */
const TIPS = { find: 'Места: попробуй сначала запомнить верхний ряд, потом нижний.', blink: 'Внимание: держи взгляд в центре, кольцо у края заметишь краем глаза.' }
function tipFor(day: DayRecord): string {
  const weak = (['find', 'blink'] as const).map((id) => ({ id, r: day.tasks[id] })).filter((x) => x.r && x.r.correct < x.r.total * 0.75).sort((a, b) => (a.r?.correct ?? 0) / (a.r?.total ?? 1) - (b.r?.correct ?? 0) / (b.r?.total ?? 1))[0]
  return weak ? TIPS[weak.id] : ''
}

export function Summary({ day, onReview, onAgain, quiet = false, fresh = false }: { fresh?: boolean; /** Главная кнопка экрана — другая. */ quiet?: boolean; day: DayRecord; onReview: (m: Miss) => void; /** Сыграть три игры ещё раз, без зачёта. */ onAgain: () => void }) {
  const [status, setStatus] = useState<'' | 'copy' | 'none'>('')
  const info = streakInfo(Object.keys(getSave().days), day.date, getSave().shields)
  const link = gameLink() // результат — без приглашения в друзья: оно отдельно, в «Друзьях»
  const text = `${chatText(day, info.current)}\nСыграть тоже:`
  const mine = dayShare(day)
  // сравниваем только с прошлым днём такой же сложности, а не с любым вчерашним
  const same = sameLevel(Object.values(getSave().days), dayTotal, day.date, true)
  const was = same ? dayTotal(getSave().days[same.from.date] as DayRecord) : null
  const pose = poseFor(mine)
  const miss = missToReview(getSave().misses, day.date, 1, 'day')
  const tip = miss?.count ? `${miss.late ? 'На счёте вышло время. ' : ''}${solveCount(miss.count).short.replace(/ ([+−]) /g, '\u00a0$1\u00a0')}.` : tipFor(day) || warmLine(mine)
  const c = getSave().capsule
  const next = addDays(day.date, 1)
  const tomorrow = c && c.madeOn === today() && c.answers.length === 0 ? tomorrowText(c) : `Завтра новый набор: ${weekdayName(next)}, ${difficultyLabel(next)}.`

  const send = async () => {
    if (TEST && window.mindloop) window.mindloop.share.last = `${text} ${link}`
    const how = await share(link, text)
    setStatus(how === 'copy' ? 'copy' : how === 'none' ? 'none' : '')
  }

  return (
    <section className="summary" data-testid="summary">
      <div className={fresh ? 'result-card scene-card fresh' : 'result-card scene-card'}>
        <DayResult day={day} hero={pose && <span className="cheer">{fresh && pose === 'wink' && <Burst />}<Mascot pose={fresh && pose === 'wink' ? 'win' : pose} size={96} className="mascot-result" /></span>} />
        {same && was && <p className="hint">{shortDate(same.from.date)}, такая же сложность: {was.correct} из {was.total}</p>}
        {!same && levelForDate(day.date) >= WEEKEND_LEVEL && <p className="hint" data-testid="weekend-hint">День трудный, в понедельник легче.</p>}
        <p className="warm" data-testid="day-tip">{tip}</p>
        {miss && <button className="btn secondary" data-testid="review-start" onClick={() => onReview(miss)}>Попробовать похожий пример</button>}
        {tomorrow && <p className="tomorrow" data-testid="capsule-tomorrow">{tomorrow}</p>}
      </div>
      <div className="two">
        <button className={quiet ? 'btn secondary' : 'btn'} aria-label="Поделиться результатом" onClick={() => void send()}>Поделиться</button>
        <button className="btn secondary" data-testid="again" onClick={onAgain}>Сыграть ещё</button>
      </div>
      <Toast text={status === 'copy' ? 'Скопировано, вставь в чат' : ''} />
      {(status === 'none') && <pre className="chat" data-testid="chat-text">{text} {link}</pre>}
    </section>
  )
}
