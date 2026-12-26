import { useEffect, useState } from 'react'
import { dayMonth, plural } from '../lib/dates'
import { shieldReady } from '../lib/shield'
import { Mascot } from '../Mascot'
import { askShop, buy, getShop, hasPlus, type BuyResult, type ItemId } from '../plus'
import { getSave, today } from '../state'
import { Head } from '../ui/Head'
import { Icon } from '../ui/Icon'
import { Row, Rows } from '../ui/Rows'
import { Toast } from '../ui/Toast'

const stars = (n: number): string => `${n} ${plural(n, 'звезда', 'звезды', 'звёзд')}`
const SAID: Record<BuyResult, string> = {
  ok: 'Готово, Плюс открыт. Спасибо!',
  wait: 'Звёзды списаны, Плюс откроется через минуту. Если нет — напиши /paysupport в боте.',
  cancel: '',
  gone: 'Сейчас это купить нельзя. Звёзды не списаны.',
  fail: 'Не получилось открыть оплату. Проверь связь и попробуй ещё раз.',
}

/** «Mindloop Плюс»: у кого есть — вход в него, у кого нет — что внутри и сколько стоит. */
export function Plus({ onBack, onPast, onFlags }: { onBack: () => void; onPast: () => void; onFlags: () => void }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => { void askShop() }, [])
  const shop = getShop()
  const plus = hasPlus()
  const ready = shieldReady(getSave().shields, today())
  const pay = async (item: ItemId) => {
    setBusy(true); setMsg('')
    const r = await buy(item)
    setBusy(false)
    setMsg(r === 'ok' && item === 'thanks' ? 'Спасибо! Это очень помогает.' : SAID[r])
  }
  return (
    <main className="screen" data-testid="plus" data-plus={plus}>
      <Head label="Mindloop Плюс" onBack={onBack} />
      {plus ? (
        <>
          <p className="hint" data-testid="plus-until">{shop?.mine ? 'Открыт навсегда. Спасибо, что поддерживаешь игру!' : `Открыт до ${dayMonth(shop?.until ?? today())} включительно. Сам не продлевается.`}</p>
          <Rows>
            <Row icon="journey" title="Прошлые вызовы" sub="Любой из последних 30 дней" testId="plus-past" onClick={onPast} />
            <Row icon="flag" title="Флаги" sub="10 флагов за раз: угадай страну" testId="plus-flags" onClick={onFlags} />
          </Rows>
          <div className="notice plus-shield" data-testid="plus-shield"><Icon id="shield" /><p><b>Щит серии.</b> {ready ? `Уже сработал. Снова будет готов ${dayMonth(ready)}.` : 'Готов. Пропустишь один день — серия не прервётся. Срабатывает сам, не чаще раза в неделю.'}</p></div>
        </>
      ) : (
        <>
          <section className="scene-card plus-card">
            <Mascot pose="wink" size={88} />
            <ul className="plus-list">
              <li><Icon id="journey" /><span><b>Прошлые вызовы.</b> Любой из последних 30 дней</span></li>
              <li><Icon id="flag" /><span><b>Флаги.</b> 10 за раз: угадай страну</span></li>
              <li><Icon id="shield" /><span><b>Щит серии.</b> Раз в неделю спасает её, если пропустишь день</span></li>
            </ul>
          </section>
          <p className="hint">Всё остальное в игре бесплатно.</p>
        </>
      )}
      <Toast text={msg} />
      {shop?.on && (
        <div className="plus-buy">
          {!shop.mine && <button className={plus ? 'btn secondary' : 'btn'} data-testid="buy-forever" disabled={busy} onClick={() => void pay('forever')}>Навсегда · {stars(shop.forever)}</button>}
          {!shop.mine && <button className="btn secondary" data-testid="buy-month" disabled={busy} onClick={() => void pay('month')}>{plus ? 'Ещё 30 дней' : 'На 30 дней'} · {stars(shop.month)}</button>}
          <button className="link" data-testid="buy-thanks" disabled={busy} onClick={() => void pay('thanks')}>Просто сказать спасибо · {stars(shop.thanks)}</button>
          <p className="hint small">Оплата звёздами Telegram, один раз: сама не продлевается. Условия и возврат — в боте: /terms и /paysupport. О покупке храним номер в Telegram, что куплено и номер платежа.</p>
        </div>
      )}
    </main>
  )
}
