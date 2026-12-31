import { useEffect, useState } from 'react'
import { CONFIG } from '../config'
import { copyDays, readHead, restore, state as copy, turnOff, turnOn, type CopyHead } from '../backup'
import { RESTORED } from '../lib/copyText'
import { dayMonth } from '../lib/dates'
import { eraseProgress, getSave, patch } from '../state'
import { addHomeIcon, haptic, hasCloud, homeIcon, inTelegram, setHapticEnabled } from '../telegram'
import { setSoundEnabled } from '../sound'
import { Head } from '../ui/Head'
import { Toast } from '../ui/Toast'
import { Modal } from '../ui/Modal'
import { Row, Rows } from '../ui/Rows'
import { canRemind, checkReminders, remindOff, remindOn } from '../remind'
import { ReportForm } from '../ui/ReportForm'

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
  /** Спросили «Выключить копию?»: пока нет ответа, ни в облаке, ни на телефоне ничего не меняется. */
  const [stopping, setStopping] = useState(false)
  const cloud = hasCloud()
  const on = !!save.backup

  useEffect(() => {
    if (!on && copy.last !== 'other') return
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
  /** Включаем сразу, а выключение убирает копию из облака — сначала спрашиваем. */
  const toggle = () => { if (on) setStopping(true); else void enable() }
  const disable = async () => {
    setBusy(true); setMsg('')
    const gone = await turnOff()
    const left = gone && await readHead() // своей копии уже нет; осталась чужая — её `turnOff` не трогает, так и говорим
    const foreign = gone && (left === false ? !!other : !!left)
    setBusy(false); setStopping(false)
    if (gone) { setHead(null); setOther(null) }
    setMsg(!gone ? 'Облако не ответило, копия пока включена. Попробуй ещё раз.' : foreign ? 'Этот телефон копию больше не пишет. Копия с другого телефона осталась в Telegram.' : 'Копию из Telegram убрали. Прогресс на телефоне остался.')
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
  const [icon, setIcon] = useState(false)
  useEffect(() => homeIcon(setIcon), [])
  useEffect(checkReminders, [])
  const [writing, setWriting] = useState(false)
  const remind = async () => {
    setBusy(true); setMsg('')
    const r = save.remind ? ((await remindOff()) ? 'off' : 'fail') : await remindOn()
    setBusy(false)
    setMsg(r === 'ok' ? 'Готово. Напомню вечером, если ждёт капсула или прервётся серия.' : r === 'off' ? 'Напоминания выключены.' : r === 'no' ? 'Telegram не разрешил боту писать, поэтому напоминания не включились.' : 'Не получилось связаться. Попробуй ещё раз.')
  }
  const sub = !cloud ? 'Открой игру в Telegram, чтобы включить' : !on ? 'Чтобы серия и уровни не пропали вместе с телефоном' : busy ? (stopping ? 'Выключаю…' : 'Сохраняю…') : head && !other ? `Последняя — ${dayMonth(head.date)}, ${copyDays(head.days)}` : copy.last === 'fail' ? 'Пока не дошла: нет связи с облаком' : 'Включена'

  return (
    <main className="screen settings" data-testid="settings">
      <Head label="Настройки" onBack={onBack} />
      <Rows>
        <Toggle id="set-sound" title="Звук" on={save.soundOn} onClick={sound} />
        {inTelegram() && <Toggle id="set-haptic" title="Вибрация" on={save.hapticOn} onClick={vibro} />}
        <Toggle id="set-copy" title="Копия в облаке Telegram" sub={sub} on={on} busy={busy || !cloud} onClick={toggle} />
        {canRemind() && <Toggle id="set-remind" title="Напоминания" sub="Вечером, около 19:00 по Минску, не чаще раза в день. Не играешь три дня — замолчу" on={save.remind} busy={busy} onClick={() => void remind()} />}
      </Rows>
      {other && (
        <div className="notice" data-testid="copy-other">
          <p>В Telegram уже есть копия с другого телефона: {dayMonth(other.date)}, {copyDays(other.days)}. На этом телефоне — {copyDays(Object.keys(save.days).length)}. Останется только одна.</p>
          <div className="duo2">
            <button className="btn secondary" disabled={busy} onClick={() => void take()}>Взять из Telegram</button>
            <button className="btn secondary" disabled={busy} onClick={() => void enable(true)}>Оставить с телефона</button>
          </div>
        </div>
      )}
      <Toast text={msg} />
      <Rows>
        {icon && <Row title="Значок на экран телефона" sub="Открывать игру одним касанием" testId="set-icon" onClick={addHomeIcon} />}
        <Row title="Написать о проблеме" sub="Что-то сломалось или непонятно" testId="set-report" onClick={() => setWriting(true)} />
        <Row title="Как это работает" testId="set-about" onClick={onAbout} />
        <Row title="Итоги теста за 14 дней" sub="По желанию: помочь сделать игру лучше" testId="pilot-open" onClick={onPilot} />
      </Rows>
      <button className="link danger" data-testid="erase" onClick={() => setErase(true)}>Начать с чистого листа</button>
      <p className="hint version">Mindloop {CONFIG.version}</p>
      {writing && <ReportForm onClose={() => setWriting(false)} />}
      {stopping && (
        <Modal onClose={() => { if (!busy) setStopping(false) }} testId="copy-off-dialog">
          <h2 id="exit-title">Выключить копию?</h2>
          <p>{other ? 'Копия с другого телефона останется в Telegram. Этот телефон перестанет сохранять свою, прогресс здесь не изменится.' : 'Копия исчезнет из облака Telegram. Здесь прогресс останется, но вернуть его на новом телефоне будет нельзя.'}</p>
          <button className="btn" disabled={busy} onClick={() => setStopping(false)}>Не выключать</button>
          <button className="btn secondary danger" data-testid="copy-off-yes" disabled={busy} onClick={() => void disable()}>Выключить</button>
        </Modal>
      )}
      {erase && (
        <Modal onClose={() => setErase(false)} testId="erase-dialog">
          <h2 id="exit-title">Стереть прогресс?</h2>
          <p>Пропадут серия, уровни, капсула и карточки «Копилки»{on && !other ? ', а с ними и копия в облаке' : ''}. Вернуть их будет нельзя. Друзья останутся.</p>
          <button className="btn" onClick={() => setErase(false)}>Не стирать</button>
          <button className="btn secondary danger" data-testid="erase-yes" disabled={busy} onClick={() => void wipe()}>Стереть</button>
        </Modal>
      )}
    </main>
  )
}
