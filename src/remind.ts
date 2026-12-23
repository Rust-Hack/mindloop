// Напоминания бота. Включает только сам игрок в «Настройках»; Telegram отдельно спрашивает, можно ли боту писать.
// На сервер уходит немного: день последнего вызова, серия и день капсулы, которая ждёт. Номер в Telegram сервер берёт из подписи Telegram.
import { isOpened, type Capsule } from './lib/capsule'
import { streakInfo } from './lib/score'
import { DB } from './net'
import { client } from './social'
import { NET_MODE, getSave, patch, subscribe } from './state'
import { askWrite, initData, inTelegram } from './telegram'

export interface RemindState { played: string | null; streak: number; capsule: string | null }
export function remindState(days: string[], capsule: Pick<Capsule, 'madeOn' | 'openedAt' | 'answers' | 'hintNow'> | null): RemindState {
  const played = days.reduce<string | null>((a, b) => (a !== null && a > b ? a : b), null)
  return { played, streak: played ? streakInfo(days, played).current : 0, capsule: capsule && !isOpened(capsule as Capsule) ? capsule.madeOn : null }
}
const now = (): RemindState => { const s = getSave(); return remindState(Object.keys(s.days), s.capsule) }

export const canRemind = (): boolean => NET_MODE === 'mock' || (NET_MODE === 'real' && inTelegram() && initData() !== '')

type Act = 'on' | 'state' | 'off'
async function call(act: Act): Promise<string> {
  if (NET_MODE === 'mock') { await client(); const m = (await import('./netMock')).mockControl; if (m.offline) return 'fail'; m.log.push(`remind:${act}`); return act === 'off' ? 'off' : 'on' }
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 8000)
  try {
    // Без своих заголовков: так браузеру не нужен лишний предварительный запрос.
    const r = await fetch(`${DB.url}/functions/v1/mindloop-bot?game=1`, { method: 'POST', body: JSON.stringify({ initData: initData(), act, ...now() }), signal: ctl.signal })
    return r.ok ? (((await r.json()) as { status?: string }).status ?? 'fail') : 'fail'
  } catch { return 'fail' } finally { clearTimeout(timer) }
}

let sent = ''
/** ok — включили; no — Telegram не разрешил боту писать; fail — нет связи. */
export async function remindOn(): Promise<'ok' | 'no' | 'fail'> {
  if (NET_MODE !== 'mock' && !(await askWrite())) return 'no'
  const key = JSON.stringify(now())
  if ((await call('on')) !== 'on') return 'fail'
  sent = key
  patch({ remind: true })
  return 'ok'
}
export async function remindOff(): Promise<boolean> {
  if ((await call('off')) !== 'off') return false
  patch({ remind: false })
  return true
}

let busy = false
/** Сыграл или открыл капсулу — сервер узнаёт, что напоминать уже не о чем. Выключил через бота (/stop) — переключатель здесь тоже гаснет. */
async function tell(): Promise<void> {
  if (busy || !getSave().remind || !canRemind()) return
  const key = JSON.stringify(now())
  if (key === sent) return
  busy = true
  const r = await call('state')
  busy = false
  if (r === 'off') { patch({ remind: false }); return }
  if (r === 'on') { sent = key; void tell() }
}
export function startReminders(): void {
  subscribe(() => void tell())
  void tell()
}
