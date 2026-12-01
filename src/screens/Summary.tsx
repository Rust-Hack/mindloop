import { useState } from 'react'
import { CONFIG } from '../config'
import { TASKS, poseFor, chatText, dayShare, emojiFor, streakInfo, squareFor, type DayRecord } from '../lib/score'
import { Mascot } from '../Mascot'
import { getSave, TEST } from '../state'
import { share } from '../telegram'

const pct = (x: number) => `${Math.round(x * 100)}%`

function warmLine(s: number | null): string {
  if (s === null) return ''
  if (s >= 0.85) return 'Хороший день. Покажи друзьям, у кого как.'
  if (s >= 0.6) return 'Неплохо. Завтра будет новый набор.'
  return 'Бывает. Завтра будет новый набор.'
}

export function Summary({ day }: { day: DayRecord }) {
  const [status, setStatus] = useState<'' | 'copy' | 'none'>('')
  const info = streakInfo(Object.keys(getSave().days), day.date)
  const link = CONFIG.tgAppLink || CONFIG.link
  const text = `${chatText(day, info.current)}\nСыграть тоже:`
  const mine = dayShare(day)
  const prev = Object.values(getSave().days).filter((d) => d.date < day.date && dayShare(d) !== null).sort((a, b) => (a.date < b.date ? 1 : -1))[0]
  const prevShare = prev ? dayShare(prev) : null
  const pose = poseFor(mine)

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
          <span className="sq-big" title="Вчерашнее">{day.yesterday ? emojiFor(day.yesterday) : '🧠'}</span>
        </p>
        {mine !== null && (
          <p className="vs">
            Вызов дня сыгран. В игре сегодня <b>{pct(mine)}</b>{prevShare !== null ? <span className="hint"> · в прошлый раз {pct(prevShare)}</span> : null}
          </p>
        )}
        <p className="warm">{warmLine(mine)}</p>
        <details className="more-details">
          <summary>Подробнее по заданиям</summary>
          <ul className="sq-grid">
            {TASKS.map((t) => {
              const r = day.tasks[t.id]
              return (
                <li key={t.id} className={`sqcard ${squareFor(r)}`}>
                  <span className="sq-big" aria-hidden="true">{emojiFor(r)}</span>
                  <span className="sq-text"><span className="sq-title">{t.title}</span>
                  <span className="sq-count">{r ? `${r.correct} из ${r.total}` : ''}</span></span>
                </li>
              )
            })}
            <li className={`sqcard ${squareFor(day.yesterday)}`}>
              <span className="sq-big" aria-hidden="true">{day.yesterday ? emojiFor(day.yesterday) : '🧠'}</span>
              <span className="sq-text"><span className="sq-title">Вчерашнее</span>
              <span className="sq-count">{day.yesterday ? `${day.yesterday.correct} из ${day.yesterday.total}` : 'завтра спрошу'}</span></span>
            </li>
          </ul>
          {day.recall && <p className="hint">Пара на закрепление: {day.recall.correct ? 'вспомнил' : 'не вспомнил'}</p>}
        </details>
      </div>
      <button className="btn" onClick={() => void send()}>Отправить в чат</button>
      <p className="hint status" role="status">{status === 'copy' ? 'Скопировал, вставь в чат' : ''}</p>
      {(status === 'none') && <pre className="chat" data-testid="chat-text">{text} {link}</pre>}
    </section>
  )
}
