import { useEffect, useState } from 'react'
import { CONFIG } from '../config'
import { copyDays, readHead, restore, state as copy, turnOff, turnOn, type CopyHead } from '../backup'
import { RESTORED } from '../lib/copyText'
import { dayMonth } from '../lib/dates'
import { eraseProgress, getSave, patch } from '../state'
import { haptic, hasCloud, inTelegram, setHapticEnabled } from '../telegram'
import { setSoundEnabled } from '../sound'
import { Head } from '../ui/Head'
import { Modal } from '../ui/Modal'
import { Row, Rows } from '../ui/Rows'

function Toggle({ title, sub, on, busy, onClick, id }: { title: string; sub?: string; on: boolean; busy?: boolean; onClick: () => void; id: string }) {
  return (
    <li>
      <button className="nav-row" role="switch" aria-checked={on} disabled={busy} data-testid={id} onClick={onClick}>
        <span className="nav-text"><b>{title}</b>{sub && <span className="nav-sub">{sub}</span>}</span>
        <span className="switch" aria-hidden="true" />
      </button>
    </li>
  )
}

/** «Настройки»: звук, вибрация, копия прогресса, итоги теста и начать заново. */
export function Settings({ onBack, onPilot, onAbout }: { onBack: () => void; onPilot: () => void; onAbout: () => void }) {
  const save = getSave()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  /** Копия, которую записал другой телефон: выбираем, какую оставить. */
  const [other, setOther] = useState<CopyHead | null>(null)
  const [head, setHead] = useState<CopyHead | null>(null)
  const [erase, setErase] = useState(false)
  const cloud = hasCloud()
  const on = !!save.backup

  useEffect(() => {
    if (!on) return
    let off = false
    void readHead().then((h) => { if (!off && h) { setHead(h); if (h.id !== getSave().backup?.id) setOther(h) } })
    return () => { off = true }
  }, [on])

  const sound = () => { setSoundEnabled(!save.soundOn); patch({ soundOn: !save.soundOn }) }
  const vibro = () => { setHapticEnabled(!save.hapticOn); patch({ hapticOn: !save.hapticOn }); haptic('light') }
  const enable = async (force = false) => {
    setBusy(true); setMsg('')
    const r = await turnOn(force)
    const h = await readHead()
    setBusy(false)
    if (r === 'other') { setOther(h || null); return }
    setOther(null)
    setHead(h || null)
    setMsg(r === 'ok' ? 'Копия сохранена.' : r === 'big' ? 'Копия не поместилась в облако.' : 'Облако не ответило. Попробуем ещё раз через минуту.')
  }
  const toggle = async () => {
    if (!on) { await enable(); return }
    setBusy(true)
    const gone = await turnOff()
    setBusy(false)
    if (gone) { setHead(null); setOther(null) }
    setMsg(gone ? 'Копию из облака убрали. Прогресс на телефоне остался.' : 'Облако не ответило, копия пока включена. Попробуй ещё раз.')
  }
  const take = async () => {
    if (!other) return
    setBusy(true)
    const r = await restore(other)
    const h = await readHead()
    setBusy(false)
    setMsg(RESTORED[r])
    if (r === 'ok') { setOther(null); setHead(h || null) } else if (r === 'changed' && h) setOther(h)
  }
  const wipe = async () => {
    setBusy(true)
    const gone = !on || await turnOff()
    setBusy(false)
    if (!gone) { setErase(false); setMsg('Облако не ответило, поэтому ничего не стёрли. Попробуй ещё раз.'); return }
    eraseProgress()
    setErase(false)
    onBack()
  }
  const sub = !cloud ? 'Работает, когда игра открыта в Telegram' : !on ? 'Чтобы серия и уровни не пропали вместе с телефоном' : busy ? 'Сохраняю…' : head && !other ? `Последняя — ${dayMonth(head.date)}, ${copyDays(head.days)}` : copy.last === 'fail' ? 'Пока не дошла: нет связи с облаком' : 'Включена'

  return (
    <main className="screen settings" data-testid="settings">
      <Head label="Настройки" onBack={onBack} />
      <Rows>
        <Toggle id="set-sound" title="Звук" on={save.soundOn} onClick={sound} />
        {inTelegram() && <Toggle id="set-haptic" title="Вибрация" on={save.hapticOn} onClick={vibro} />}
        <Toggle id="set-copy" title="Копия в облаке Telegram" sub={sub} on={on} busy={busy || !cloud} onClick={() => void toggle()} />
      </Rows>
      {other && (
        <div className="notice" data-testid="copy-other">
          <p>В облаке уже есть копия с другого телефона: {dayMonth(other.date)}, {copyDays(other.days)}. Здесь — {copyDays(Object.keys(save.days).length)}. Останется только одна.</p>
          <div className="duo2">
            <button className="btn secondary" disabled={busy} onClick={() => void take()}>Взять ту</button>
            <button className="btn secondary" disabled={busy} onClick={() => void enable(true)}>Оставить эту</button>
          </div>
        </div>
      )}
      <p className="hint status" role="status">{msg}</p>
      <Rows>
        <Row title="Как это работает" testId="set-about" onClick={onAbout} />
        <Row title="Итоги теста за 14 дней" sub="Посмотреть, как идёт игра, по числам" testId="pilot-open" onClick={onPilot} />
      </Rows>
      <button className="link danger" data-testid="erase" onClick={() => setErase(true)}>Начать с чистого листа</button>
      <p className="hint version">Mindloop {CONFIG.version}</p>
      {erase && (
        <Modal onClose={() => setErase(false)} testId="erase-dialog">
          <h2 id="exit-title">Стереть прогресс?</h2>
          <p>Пропадут серия, уровни, капсула и карточки «Копилки»{on ? ', а с ними и копия в облаке' : ''}. Вернуть их будет нельзя. Друзья останутся.</p>
          <button className="btn" onClick={() => setErase(false)}>Не стирать</button>
          <button className="btn secondary danger" data-testid="erase-yes" disabled={busy} onClick={() => void wipe()}>Стереть</button>
        </Modal>
      )}
    </main>
  )
}
