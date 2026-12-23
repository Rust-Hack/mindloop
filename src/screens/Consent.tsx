import { useEffect, useRef, useState } from 'react'
import { Mascot } from '../Mascot'
import { chatNow, declineFriends, enableFriends } from '../social'

/** Экран перед первым включением друзей: что увидят, кто увидит и с какого дня. Без согласия ничего не уходит на сервер.
 *  Приглашение здесь не принимается: для него свой экран. Видимость в чате — отдельной галочкой (по умолчанию выключена). */
export function Consent({ onDone }: { onDone: (enabled: boolean) => void }) {
  const [busy, setBusy] = useState(false)
  const [inChat, setInChat] = useState(false)
  const [fail, setFail] = useState(false)
  const chat = chatNow()
  // Ушли с экрана, пока сеть думала: включение доходит само, но никуда не переводим.
  const here = useRef(true)
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])
  const yes = async () => { setBusy(true); const ok = await enableFriends(inChat); if (!here.current) return; if (ok) onDone(true); else { setBusy(false); setFail(true) } }
  const no = () => { declineFriends(); onDone(false) }
  return (
    <main className="screen consent" data-testid="consent">
      <Mascot pose="friends" size={144} className="consent-hero" />
      <h2>Друзья</h2>
      <ul className="facts-list">
        <li><b>Что увидят:</b> имя, серию, процент верных ответов и цветные отметки за вызов дня.</li>
        <li><b>Кто:</b> только друзья, которых добавишь сам.</li>
        <li><b>С какого дня:</b> с сегодняшнего. Прошлые дни не отправляем.</li>
        <li><b>Останется у тебя:</b> капсула, тренировки и «Копилка».</li>
      </ul>
      {chat && (
        <label className="check">
          <input type="checkbox" data-testid="chat-check" checked={inChat} onChange={(e) => setInChat(e.target.checked)} />
          <span>Показывать результат и в этом чате: его увидят участники, которые тоже это включили</span>
        </label>
      )}
      <p className="hint">Выключить и удалить себя можно в «Друзьях».</p>
      <div className="foot">
      {fail && <p role="alert">Telegram не ответил. Попробуй ещё раз.</p>}
      <button className="btn" onClick={() => void yes()} disabled={busy}>{busy ? 'Включаю…' : 'Включить друзей'}</button>
      <button className="btn secondary" onClick={no} disabled={busy}>Не сейчас</button>
      </div>
    </main>
  )
}
