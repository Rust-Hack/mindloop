import { useState } from 'react'
import { NOTE_MAX } from '../lib/report'
import { sendNote } from '../report'
import { Modal } from './Modal'

const FAIL = { full: 'Сегодня пришло очень много сообщений. Попробуй завтра.', fail: 'Не отправилось: нет связи. Текст на месте, попробуй ещё раз.' }

/** Недописанное: закрыл окно случайно — откроешь снова, текст на месте. Только в памяти, до выхода из игры. */
let draft = ''

/** «Написать о проблеме»: текст и одна кнопка. Не отправилось — написанное остаётся. */
export function ReportForm({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState(draft)
  const [st, setSt] = useState<'' | 'busy' | 'ok' | 'full' | 'fail'>('')
  if (st === 'ok') return (
    <Modal onClose={onClose} testId="report-dialog">
      <h2 id="exit-title">Спасибо!</h2>
      <p>Сообщение дошло. Разберёмся и поправим.</p>
      <button className="btn" onClick={onClose}>Закрыть</button>
    </Modal>
  )
  return (
    <Modal onClose={onClose} testId="report-dialog">
      <h2 id="exit-title">Что не так?</h2>
      <textarea className="note" aria-label="Что случилось" placeholder="Что происходило и что пошло не так" rows={4} maxLength={NOTE_MAX} value={text} onChange={(e) => { draft = e.target.value; setText(draft) }} />
      <p className="hint small">Придёт только текст, версия игры и вид телефона. Имени и номера мы не увидим, поэтому ответить не сможем.</p>
      {(st === 'full' || st === 'fail') && <p role="alert">{FAIL[st]}</p>}
      <button className="btn" disabled={st === 'busy' || text.trim() === ''} onClick={() => { setSt('busy'); void sendNote(text).then((r) => { if (r === 'ok') draft = ''; setSt(r) }) }}>{st === 'busy' ? 'Отправляю…' : 'Отправить'}</button>
      <button className="btn secondary" onClick={onClose}>Отмена</button>
    </Modal>
  )
}
