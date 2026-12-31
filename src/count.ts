// Безымянные счётчики: сколько людей пришло и откуда, прошло первый вызов, вернулось. На сервер уходит только «плюс один» и метка ссылки.
// Кто это был, сервер не знает: ни номера, ни имени не отправляем. Нет связи — досылаем при следующем входе.
import { addDays, isDateKey } from './lib/dates'
import { client } from './social'
import { fromCopy, getSave, isFresh, NET_MODE, subscribe, today } from './state'
import { isPersistent } from './storage'
import { inTelegram, inviteFromParam, startParam } from './telegram'

export type CountEvent = 'open' | 'new' | 'start' | 'done' | 'next' | 'week'
/** `first` — день первого входа; пусто — играл ещё до счётчиков: новичком его не считаем. `wait` — что ещё не дошло. */
export interface CountState { first: string; src: string; opened: string; seen: CountEvent[]; wait: CountEvent[] }

/** Метка из ссылки `?startapp=…`. Приглашение друга и «Копилка» — свои метки, без параметра — `direct`. */
export function sourceOf(param: string | null): string {
  if (!param) return 'direct'
  if (inviteFromParam(param)) return 'friend'
  const s = param.toLowerCase()
  return /^[a-z0-9_]{1,24}$/.test(s) ? s : 'other'
}

/** Что прибавить сейчас. `n` — сколько вызовов пройдено, `began` — первый вызов начат.
 *  `copied` — прогресс приехал копией с другого телефона: там его и посчитали. Отмечаем, что первый вызов уже был, но не прибавляем. */
export function countNext(was: CountState | null, now: { day: string; fresh: boolean; n: number; began: boolean; param: string | null; copied?: boolean }): CountState {
  const s: CountState = was ?? { first: now.fresh ? now.day : '', src: now.fresh ? sourceOf(now.param) : 'old', opened: '', seen: [], wait: [] }
  const add: CountEvent[] = [], known: CountEvent[] = []
  if (s.opened !== now.day) add.push('open')
  const once = (e: CountEvent, yes: boolean, to = add) => { if (yes && !s.seen.includes(e)) to.push(e) }
  if (s.first) {
    once('new', true)
    once('start', now.began || now.n > 0, now.copied ? known : add)
    once('done', now.n > 0, now.copied ? known : add)
    once('next', now.day === addDays(s.first, 1))
    once('week', now.day >= addDays(s.first, 7))
  }
  return add.length + known.length ? { ...s, opened: now.day, seen: [...s.seen, ...known, ...add.filter((e) => e !== 'open')], wait: [...s.wait, ...add].slice(-12) } : s
}

const KEY = 'mindloop-count'
export function readCount(raw: string | null): CountState | null {
  try {
    const x = JSON.parse(raw ?? 'null') as CountState | null
    return x && (x.first === '' || isDateKey(x.first)) && typeof x.src === 'string' && typeof x.opened === 'string' && Array.isArray(x.seen) && Array.isArray(x.wait) ? x : null
  } catch { return null }
}

let state: CountState | null = null
let busy = false
let stop = false
const keep = (s: CountState): void => { state = s; try { globalThis.localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* не запомнили */ } }

async function send(): Promise<void> {
  if (busy || stop) return
  busy = true
  try {
    const c = await client()
    while (c && state?.wait.length) {
      const r = await c.count(state.wait[0] as string, state.src)
      if (!r.ok) { stop = true; break } // нет связи или счётчиков на сервере ещё нет: до следующего входа не стучимся
      keep({ ...state, wait: state.wait.slice(1) })
    }
  } finally { busy = false }
}

function step(): void {
  const s = getSave()
  const next = countNext(state, { day: today(), fresh: isFresh(), n: Object.keys(s.days).length, began: s.progress !== null, param: startParam(), copied: fromCopy() })
  if (next === state) return
  keep(next)
  void send()
}

let started = false
/** Считаем только в Telegram и только там, где прогресс сохраняется: иначе один человек был бы новым каждый раз. */
export function startCount(): void {
  if (started || !isPersistent() || !(NET_MODE === 'mock' || (NET_MODE === 'real' && inTelegram()))) return
  started = true
  try { state = readCount(globalThis.localStorage.getItem(KEY)) } catch { return }
  step()
  void send()
  subscribe(step)
}
