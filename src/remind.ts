// Напоминания бота. Новичку включаем сразу (`autoRemind`), остальным — переключателем в «Настройках». Без разрешения Telegram бот писать не может.
// На сервер уходит немного: день последнего вызова, серия и день капсулы, которая ждёт. Номер в Telegram сервер берёт из подписи Telegram.
import { isOpened, type Capsule } from './lib/capsule'
import { streakInfo } from './lib/score'
import { DB } from './net'
import { client } from './social'
import { isPersistent } from './storage'
import { NET_MODE, getSave, hasConflict, patch, subscribe } from './state'
import { askWrite, canWrite, initData, inTelegram, isTelegramUrl } from './telegram'

export interface RemindState { played: string | null; streak: number; capsule: string | null }
export function remindState(days: string[], capsule: Pick<Capsule, 'madeOn' | 'openedAt' | 'answers' | 'hintNow'> | null, shields: string[] = []): RemindState {
  const played = days.reduce<string | null>((a, b) => (a !== null && a > b ? a : b), null)
  return { played, streak: played ? streakInfo(days, played, shields).current : 0, capsule: capsule && !isOpened(capsule as Capsule) ? capsule.madeOn : null }
}
const now = (): RemindState => { const s = getSave(); return remindState(Object.keys(s.days), s.capsule, s.shields) }

export const canRemind = (): boolean => NET_MODE === 'mock' || (NET_MODE === 'real' && inTelegram() && initData() !== '')

/** Первый экран рисуется раньше, чем загрузится Telegram: о напоминаниях предупреждаем уже по адресу. */
export const willRemind = (): boolean => canRemind() || (NET_MODE === 'real' && isTelegramUrl(globalThis.location?.hash ?? '', globalThis.location?.search ?? ''))

/** «Здесь ещё не играли, свой день не меняй»: давний день сервер не ставит поверх более свежего с другого телефона. Пустой день стёр бы его. */
const LONG_AGO = '2020-01-01'
const asking = (): RemindState => { const s = now(); return { ...s, played: s.played ?? LONG_AGO } }

type Act = 'on' | 'state' | 'off'
async function call(act: Act, what: RemindState = now()): Promise<string> {
  if (NET_MODE === 'mock') { await client(); const m = (await import('./netMock')).mockControl; if (m.offline) return 'fail'; m.log.push(`remind:${act}`); return act === 'on' || (act === 'state' && getSave().remind) ? 'on' : 'off' }
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 8000)
  try {
    // keepalive: сыграл и сразу закрыл игру — запрос всё равно уйдёт, и вечером не придёт лишнее напоминание.
    // Без своих заголовков: так браузеру не нужен лишний предварительный запрос.
    const r = await fetch(`${DB.url}/functions/v1/mindloop-bot?game=1`, { method: 'POST', body: JSON.stringify({ initData: initData(), act, ...what }), keepalive: true, signal: ctl.signal })
    return r.ok ? (((await r.json()) as { status?: string }).status ?? 'fail') : 'fail'
  } catch { return 'fail' } finally { clearTimeout(timer) }
}

/** Что сервер уже знает. Помним и между запусками: ничего не изменилось — при открытии игры сервер не трогаем (бесплатных вызовов на всех ограниченно). */
const SENT_KEY = 'mindloop-remind-sent'
const readSent = (): string => { try { return globalThis.localStorage.getItem(SENT_KEY) ?? '' } catch { return '' } }
let sent = isPersistent() ? readSent() : ''
function setSent(key: string): void {
  sent = key
  if (isPersistent()) try { globalThis.localStorage.setItem(SENT_KEY, key) } catch { /* не запомнили — спросим сервер лишний раз */ }
}
/** Метки в `seenHowTo`: новичок, которому напоминания ещё не включали, и «уже решено» — сами больше не включаем. */
export const REMIND_NEW = 'remind-new'
export const REMIND_DONE = 'remind-done'
const decided = () => ({ ...getSave().seenHowTo, [REMIND_DONE]: true })
let trying = false
/** Новичку включаем сами, один раз. Боту писать ещё нельзя — Telegram спросит, но только при `ask` (после первого вызова). Нет связи — попробуем при следующем входе. */
export async function autoRemind(ask = false): Promise<void> {
  const s = getSave()
  if (trying || !s.seenHowTo[REMIND_NEW] || s.seenHowTo[REMIND_DONE] || s.remind || hasConflict() || !canRemind()) return
  if (NET_MODE !== 'mock' && !canWrite() && !ask) return
  trying = true
  if ((await remindOn()) === 'no') patch({ seenHowTo: decided() }) // отказал — больше не спрашиваем
  trying = false
}
/** ok — включили; no — Telegram не разрешил боту писать; fail — нет связи. */
export async function remindOn(): Promise<'ok' | 'no' | 'fail'> {
  if (NET_MODE !== 'mock' && !canWrite() && !(await askWrite())) return 'no'
  const key = JSON.stringify(now())
  // Уже включены на другом телефоне — только присоединяемся: его день и серия на сервере остаются.
  const known = await call('state', asking())
  if (known !== 'on' && (known !== 'off' || (await call('on')) !== 'on')) return 'fail'
  setSent(key)
  patch({ remind: true, seenHowTo: decided() })
  return 'ok'
}
export async function remindOff(): Promise<boolean> {
  if ((await call('off')) !== 'off') return false
  setSent('')
  patch({ remind: false, seenHowTo: decided() })
  return true
}

let busy = false
let check = false
let retryAt = 0
const RETRY_MS = 60_000
/** Сыграл или открыл капсулу — сервер узнаёт, что напоминать уже не о чем. Выключил через бота (/stop) — переключатель здесь тоже гаснет. */
async function tell(): Promise<void> {
  if (busy || hasConflict() || Date.now() < retryAt || !getSave().remind || !canRemind()) return
  const key = JSON.stringify(now())
  const only = key === sent || sent === '' // здесь ничего не менялось: только спрашиваем
  if (key === sent && !check) return
  busy = true
  const r = await call('state', only ? asking() : now())
  busy = false
  if (r === 'on' || r === 'off') check = false
  if (r === 'off') { setSent(''); patch({ remind: false }); return }
  if (r === 'on') { setSent(key); void tell() } else retryAt = Date.now() + RETRY_MS // нет связи — не стучимся на каждое нажатие
}
/** Открыл «Настройки»: спрашиваем сервер, не выключили ли напоминания через бота (/stop). */
export function checkReminders(): void { check = true; void tell() }
export function startReminders(): void {
  subscribe(() => void tell())
  void tell()
  void autoRemind()
}
