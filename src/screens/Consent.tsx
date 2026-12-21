import { useState } from 'react'
import { Mascot } from '../Mascot'
import { chatNow, declineFriends, enableFriends, hasPendingInvite } from '../social'

/** Экран перед первым включением друзей: что увидят, кто увидит и с какого дня. Без согласия ничего не уходит на сервер.
 *  Приглашение и чат — разные вещи: друга подтверждаешь кнопкой, видимость в чате — отдельной галочкой (по умолчанию выключена). */
export function Consent({ onDone }: { onDone: (enabled: boolean) => void }) {
  const [busy, setBusy] = useState(false)
  const [inChat, setInChat] = useState(false)
  const invited = hasPendingInvite()
  const chat = chatNow()
  const yes = async () => { setBusy(true); await enableFriends(inChat); onDone(true) }
  const no = () => { declineFriends(); onDone(false) }
  return (
    <main className="screen consent" data-testid="consent">
      <Mascot pose="hero" size={80} className="consent-hero" />
      <h2>{invited ? 'Тебя позвали в друзья' : 'Друзья'}</h2>
      <ul className="facts-list">
        <li><b>Что увидят:</b> имя, квадраты и процент за вызов дня, серию.</li>
        <li><b>Кто:</b> {invited ? 'тот, кто прислал ссылку, и друзья, которых позовёшь сам' : 'только друзья, которых позовёшь сам'}.</li>
        <li><b>С какого дня:</b> с сегодняшнего. Прошлые дни не отправляем.</li>
        <li><b>Останется у тебя:</b> пары на завтра, тренировки и «Копилка».</li>
      </ul>
      {chat && (
        <label className="check">
          <input type="checkbox" data-testid="chat-check" checked={inChat} onChange={(e) => setInChat(e.target.checked)} />
          <span>Показывать результат и в этом чате: его увидят участники, которые тоже это включили</span>
        </label>
      )}
      <button className="btn" onClick={() => void yes()} disabled={busy}>{invited ? 'Принять приглашение' : 'Включить'}</button>
      <button className="btn secondary" onClick={no} disabled={busy}>{invited ? 'Играть одному' : 'Не сейчас'}</button>
      <p className="hint">Выключить и удалить себя можно в «Друзьях».</p>
    </main>
  )
}
