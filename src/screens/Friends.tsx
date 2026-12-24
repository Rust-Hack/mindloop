import { useCallback, useEffect, useRef, useState } from 'react'
import { NAME_MAX, inviteLink, squaresEmoji, summaryLine } from '../lib/friends'
import { plural } from '../lib/dates'
import { Mascot } from '../Mascot'
import { playedCount, sortRows, type FriendRow, type NetFail } from '../net'
import { chatNow, chatState, clearNotice, deleteMe, joinChat, leaveChat, loadFriends, removeFriend, renameMe } from '../social'
import { getFriends, TEST, today } from '../state'
import { share } from '../telegram'
import { Head } from '../ui/Head'
import { Modal } from '../ui/Modal'
import { More } from '../ui/More'
import { Toast } from '../ui/Toast'

type Load = { k: 'load' } | { k: 'fail'; why: NetFail } | { k: 'ok'; day: string; rows: FriendRow[] }

/** Столько строк видно сразу: в длинном списке «Пригласить» и остальное не уезжает далеко вниз. */
const FIRST_ROWS = 10

const INVITE_TEXT = 'Играем в Mindloop: сравним, как у кого вызов дня. Заходи:'

export function Friends({ onBack }: { onBack: () => void }) {
  const f = getFriends()
  const [load, setLoad] = useState<Load>({ k: 'load' })
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(f.name)
  const [confirm, setConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  /** Режим «убрать друга» и кого убираем (ждёт подтверждения). */
  const [pruning, setPruning] = useState(false)
  const [target, setTarget] = useState<FriendRow | null>(null)
  const [all, setAll] = useState(false)

  const [checking, setChecking] = useState(false)
  const refresh = useCallback(async () => {
    // Что уже на экране, остаётся до ответа: иначе всё под ним прыгает. Вчерашний список не держим.
    setLoad((was) => (was.k === 'fail' || (was.k === 'ok' && was.day === today()) ? was : { k: 'load' }))
    setChecking(true)
    const r = await loadFriends(true)
    setLoad(r.ok ? { k: 'ok', day: r.data.day, rows: sortRows(r.data.rows) } : { k: 'fail', why: r.error })
    setChecking(false)
  }, [])
  /** Новость, с которой пришли: «Новый друг: Аня». На главном экране её после этого уже нет. */
  const [news] = useState(f.notice)
  const date = today()
  useEffect(() => { clearNotice(); void refresh() }, [refresh, date]) // наступил новый день — вчерашние результаты за сегодняшние не выдаём
  // Вернулись в игру спустя время: список мог устареть.
  const left = useRef(0)
  useEffect(() => {
    const v = () => { if (document.visibilityState === 'hidden') left.current = Date.now(); else if (left.current && Date.now() - left.current > 60_000) void refresh() }
    document.addEventListener('visibilitychange', v)
    return () => document.removeEventListener('visibilitychange', v)
  }, [refresh])

  const invite = async () => {
    if (!getFriends().invite) { setMsg('Готовлю ссылку…'); await refresh() }
    const code = getFriends().invite
    if (!code) { setMsg('Нет связи: личная ссылка появится, когда сеть вернётся.'); return }
    const link = inviteLink(code)
    if (TEST && window.mindloop) window.mindloop.share.last = `${INVITE_TEXT} ${link}`
    const how = await share(link, INVITE_TEXT)
    setMsg(how === 'copy' ? 'Скопировано, вставь в чат' : how === 'none' ? `Ссылка: ${link}` : '')
  }
  const saveName = async () => {
    setSaving(true)
    const sent = await renameMe(draft)
    setSaving(false)
    setEditing(false)
    setMsg(sent ? '' : 'Нет связи: друзья увидят новое имя, когда она появится.')
    void refresh()
  }
  const remove = async () => {
    setSaving(true)
    const ok = await deleteMe()
    setSaving(false)
    if (ok) onBack()
    else { setConfirm(false); setMsg('Нет связи: удалить не получилось. Попробуй ещё раз, когда сеть появится.') }
  }

  const NO_NET = 'Нет связи: не получилось. Попробуй ещё раз, когда сеть появится.'
  const drop = async (r: FriendRow) => {
    setSaving(true)
    const ok = await removeFriend(r.ref)
    setSaving(false)
    setTarget(null)
    if (ok) { setPruning(false); setMsg(''); void refresh() } else setMsg(NO_NET)
  }
  const chat = chatNow()
  const inChat = chat ? chatState(chat) : 'off'
  const otherChats = f.chats.filter((c) => c !== chat)
  const enter = async () => { await joinChat(); void refresh() }
  const leave = async (list: string[]) => {
    let ok = true
    for (const c of list) ok = (await leaveChat(c)) && ok
    setMsg(ok ? '' : NO_NET)
    void refresh()
  }

  const rows = load.k === 'ok' ? load.rows : []
  const { played, total } = playedCount(rows)
  const long = rows.length > FIRST_ROWS + 2 // ради одной-двух строк список не прячем
  const seen = long && !all && !pruning ? rows.slice(0, FIRST_ROWS) : rows
  const alone = load.k === 'ok' && rows.filter((r) => !r.me).length === 0

  return (
    <main className="screen friends" data-testid="friends">
      <Head label="Друзья" onBack={onBack} />

      {news && <p className="notice" role="status" data-testid="friends-news">{news}</p>}
      {load.k === 'load' && <p className="hint" role="status">Загружаю…</p>}
      {load.k === 'fail' && (
        <div className="notice" role="alert" data-testid="friends-offline">
          <p>Нет связи. Игра работает как обычно, а друзья появятся, когда сеть вернётся.</p>
          <button className="btn secondary" disabled={checking} onClick={() => void refresh()}>{checking ? 'Проверяю…' : 'Повторить'}</button>
        </div>
      )}
      {load.k === 'ok' && (
        <>
          <p className="friends-sum" data-testid="friends-sum">{alone ? 'Пока в списке только ты' : summaryLine({ day: load.day, played, total }, load.day)}</p>
          {alone && (
            <div className="friends-empty scene-card" data-testid="friends-empty">
              <Mascot pose="friends" size={144} />
              <p>Позови друга: вы увидите результаты друг друга. Сравниваем только вызов дня, он одинаковый у всех.</p>
            </div>
          )}
          <ul className="frows" aria-label="Друзья сегодня">
            {seen.map((r, i) => (
              <li key={`${r.name}-${i}`} className={`frow ${r.me ? 'me' : ''} ${r.played ? '' : 'idle'}`} data-testid="friend-row">
                <span className="fname">{r.name}{r.me ? ' (ты)' : ''}</span>
                {r.played
                  ? <><span className="fsq" role="img" aria-label={`Квадраты дня: ${squaresEmoji(r.squares)}`}>{(r.squares ?? '').split('').map((c, k) => <i key={k} data-c={c} />)}</span><span className="fpct">{r.share}%</span>{r.streak > 0 && <span className="fstreak hint">серия: {r.streak} {plural(r.streak, 'день', 'дня', 'дней')}</span>}</>
                  : <span className="hint fwait">пока без игры</span>}
                {pruning && r.ref && <button className="link danger fdrop" data-testid="friend-drop" onClick={() => setTarget(r)}>Убрать</button>}
              </li>
            ))}
          </ul>
          {long && !pruning && <More open={all} onToggle={() => setAll(!all)} label={`Показать всех: ${rows.length}`} less="Свернуть список" testId="friends-all" />}
          {target && (
            <Modal onClose={() => setTarget(null)} testId="drop-confirm">
              <h2 id="exit-title">Убрать из друзей?</h2>
              <p><b className="fname">{target.name}</b>: вы перестанете видеть результаты друг друга.{f.chats.length > 0 ? ' Если вы оба показываете результат в одном чате, там он останется виден.' : ''}</p>
              <div className="duo2"><button className="btn" disabled={saving} onClick={() => void drop(target)}>Убрать</button><button className="btn secondary" onClick={() => setTarget(null)}>Отмена</button></div>
            </Modal>
          )}
          {rows.some((r) => r.ref) && <button className="link" data-testid="friends-prune" onClick={() => setPruning(!pruning)}>{pruning ? 'Готово' : 'Убрать друга'}</button>}
        </>
      )}

      <button className={editing ? 'btn secondary' : 'btn'} onClick={() => void invite()}>Пригласить в друзья</button>
      <Toast text={msg} />

      {(chat || otherChats.length > 0) && (
        <section className="friends-chat" data-testid="friends-chat" aria-label="Чаты">
          {chat && (inChat !== 'off'
            ? <p data-testid="chat-state">{inChat === 'on' ? 'В этом чате твой результат видят участники, которые тоже это включили.' : 'Этот чат ещё не подтверждён: результат увидят, когда появится связь.'} <button className="link" data-testid="chat-leave" onClick={() => void leave([chat])}>Выйти из этого чата</button></p>
            : <p>Игра открыта из чата. Здесь тебя пока не видят. <button className="link" data-testid="chat-join" onClick={() => void enter()}>Показывать результат в этом чате</button></p>)}
          {otherChats.length > 0 && <p>Других чатов, где тебя видят: {otherChats.length}. Выйти из одного можно, открыв игру из него. <button className="link" onClick={() => void leave(otherChats)}>Выйти из всех</button></p>}
        </section>
      )}

      <section className="friends-me" aria-label="Ты в друзьях">
        {editing ? (
          <div className="name-edit">
            <label htmlFor="myname" className="hint">Твоё имя (до {NAME_MAX} знаков)</label>
            <input id="myname" data-testid="name-input" value={draft} maxLength={NAME_MAX} autoComplete="off" onChange={(e) => setDraft(e.target.value)} />
            <div className="duo2"><button className="btn" disabled={saving} onClick={() => void saveName()}>{saving ? 'Сохраняю…' : 'Сохранить'}</button><button className="btn secondary" onClick={() => { setEditing(false); setDraft(getFriends().name) }}>Отмена</button></div>
          </div>
        ) : (
          <p>Тебя видят как <button className="link" data-testid="name-edit" onClick={() => { setDraft(getFriends().name); setEditing(true) }}>{getFriends().name || 'Игрок'}</button></p>
        )}
        <button className="link danger" data-testid="delete-me" onClick={() => setConfirm(true)}>Удалить мои данные из «Друзей»</button>
        {confirm && (
          <Modal onClose={() => setConfirm(false)} testId="delete-confirm">
            <h2 id="exit-title">Удалить твои данные?</h2>
            <p>Имя и результаты удалятся с сервера. Друзья перестанут тебя видеть. Игра на этом телефоне останется как есть.</p>
            <div className="duo2"><button className="btn" disabled={saving} onClick={() => void remove()}>Удалить</button><button className="btn secondary" onClick={() => setConfirm(false)}>Отмена</button></div>
          </Modal>
        )}
      </section>
    </main>
  )
}
