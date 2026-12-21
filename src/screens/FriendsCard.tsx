import { useEffect } from 'react'
import { summaryLine } from '../lib/friends'
import { hasPendingInvite, loadFriends } from '../social'
import { getFriends, today } from '../state'
import type { Route } from './Today'

/** Плитка «Друзья» на главном экране и в итоге дня: сколько друзей сыграли. Данные берёт из запоминалки, обновляет в фоне. */
export function FriendsCard({ go, compact = false }: { go: (r: Route) => void; compact?: boolean }) {
  const f = getFriends()
  useEffect(() => { if (f.on === true) void loadFriends(false) }, [f.on])
  const invited = f.on !== true && hasPendingInvite()
  const line = invited ? 'Тебя позвали в друзья. Можно ответить и после игры' : f.on === true ? summaryLine(f.cache, today()) || 'Кто сегодня сыграл' : 'Позови друга: увидите результаты друг друга'
  return (
    <section className={`train-card friends-card ${compact ? 'compact' : ''}`} data-testid="friends-card" aria-labelledby="friends-title">
      {f.notice && <p className="notice" data-testid="friends-notice">{f.notice}</p>}
      <h2 id="friends-title">Друзья</h2>
      <p className="when" data-testid="friends-line">{line}</p>
      <button className="btn secondary" data-testid="friends-open" onClick={() => go('friends')}>{invited ? 'Посмотреть приглашение' : f.on === true ? 'Открыть' : 'Включить друзей'}</button>
    </section>
  )
}
