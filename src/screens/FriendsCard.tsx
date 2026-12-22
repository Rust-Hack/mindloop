import { useEffect } from 'react'
import { summaryLine } from '../lib/friends'
import { loadFriends } from '../social'
import { getFriends, today } from '../state'
import { Row } from '../ui/Rows'
import type { Route } from './Today'

/** Строка «Друзья» на главном экране: сколько друзей сыграли. Данные берёт из запоминалки, обновляет в фоне. */
export function FriendsCard({ go }: { go: (r: Route) => void }) {
  const f = getFriends()
  useEffect(() => { if (f.on === true) void loadFriends(false) }, [f.on])
  const line = f.on === true ? summaryLine(f.cache, today()) || 'Кто сегодня сыграл' : 'Позови друга: увидите результаты друг друга'
  return <Row id="friends-card" testId="friends-open" title="Друзья" subId="friends-line" sub={line} onClick={() => go('friends')} />
}
