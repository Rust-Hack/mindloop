import { useEffect, useRef, useState } from 'react'
import { Mascot } from '../Mascot'
import { acceptInvite, chatNow, pendingInvite, skipInvite, type InviteAnswer } from '../social'
import { getFriends } from '../state'

const OVER: Partial<Record<InviteAnswer, string>> = {
  gone: 'Приглашение больше не действует. Попроси у друга новую ссылку.',
  self: 'Это твоя собственная ссылка: добавлять некого.',
  full: 'У одного из вас уже 200 друзей, больше добавить нельзя.',
}

/** «Добавить друга?» — приглашение из ссылки. Принимается только кнопкой и только то, что показано; до неё в сеть ничего не уходит.
 *  Чьё оно, заранее неизвестно: ссылку могли переслать, поэтому имя не угадываем. */
export function Invite({ onDone }: { onDone: (to: 'today' | 'friends') => void }) {
  const [code] = useState(pendingInvite)
  const [state, setState] = useState<'ask' | 'busy' | InviteAnswer>(code ? 'ask' : 'gone')
  const [first] = useState(getFriends().on !== true)
  const [inChat, setInChat] = useState(false)
  // Ушли с экрана, пока ждали ответа: дальше никуда не переводим, новость будет на главном экране.
  const here = useRef(true)
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])

  const add = async () => {
    setState('busy')
    const r = await acceptInvite(code, inChat)
    if (!here.current) return
    if (r === 'ok') onDone('friends')
    else setState(r)
  }
  const head = <header className="bar"><button className="link" onClick={() => onDone('today')}>Назад</button><span className="bar-label">Приглашение</span></header>
  const over = OVER[state as InviteAnswer]
  if (over) {
    return (
      <main className="screen consent" data-testid="invite">
        {head}
        <p className="notice" role="status">{over}</p>
        <button className="btn" onClick={() => onDone('today')}>К игре</button>
      </main>
    )
  }
  const chat = first ? chatNow() : null
  const busy = state === 'busy'
  return (
    <main className="screen consent" data-testid="invite">
      {head}
      <Mascot pose="hero" size={80} className="consent-hero" />
      <h2>Добавить друга?</h2>
      <p>Вы будете видеть имена друг друга, результат вызова дня и серию. Капсулы, тренировки, Копилка и итоги теста останутся личными.</p>
      {first && <p className="hint">Вместе с этим включатся друзья в игре: результаты пойдут с сегодняшнего дня, прошлые дни не отправим. Выключить и удалить себя можно в «Друзьях».</p>}
      {chat && (
        <label className="check">
          <input type="checkbox" data-testid="chat-check" checked={inChat} onChange={(e) => setInChat(e.target.checked)} />
          <span>Показывать результат и в этом чате: его увидят участники, которые тоже это включили</span>
        </label>
      )}
      {state === 'fail' ? (
        <>
          <p className="notice" role="alert">Не удалось добавить друга. Повторить?</p>
          <button className="btn" onClick={() => void add()}>Повторить</button>
          <button className="btn secondary" onClick={() => onDone('today')}>Закрыть</button>
        </>
      ) : (
        <>
          <button className="btn" disabled={busy} onClick={() => void add()}>{busy ? 'Добавляю…' : 'Добавить'}</button>
          <button className="btn secondary" disabled={busy} onClick={() => { skipInvite(code); onDone('today') }}>Пропустить</button>
        </>
      )}
    </main>
  )
}
