// «Mindloop Плюс»: что куплено, знает сервер бота (по подписи Telegram). Здесь — его последний ответ и покупка за звёзды.
// Пока продажи выключены и Плюса нет, игра о нём нигде не говорит.
import { DB } from './net'
import { shieldFor } from './lib/shield'
import { getSave, hasConflict, NET_MODE, patch, redraw, subscribe, TEST_PLUS, today } from './state'
import { isPersistent } from './storage'
import { initData, inTelegram, openInvoice } from './telegram'

export type ItemId = 'month' | 'forever' | 'thanks'
export interface Shop { on: boolean; month: number; forever: number; thanks: number; /** Куплен навсегда. */ mine: boolean; /** Оплачен по этот день. */ until: string | null }

const KEY = 'mindloop-plus'
/** Открыл игру — спрашиваем сервер не чаще раза в 6 часов: бесплатных вызовов на всех ограниченно. На экране Плюса — всегда. */
const FRESH_MS = 6 * 3_600_000

export function parseShop(x: unknown): Shop | null {
  if (typeof x !== 'object' || x === null) return null
  const o = x as Record<string, unknown>
  const price = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0)
  const s = { on: o.on === true, month: price(o.month), forever: price(o.forever), thanks: price(o.thanks), mine: o.mine === true, until: typeof o.until === 'string' && /^\d{4}-\d\d-\d\d$/.test(o.until) ? o.until : null }
  return s.month && s.forever && s.thanks ? s : null
}
function read(): { shop: Shop; at: number } | null {
  if (!isPersistent()) return null
  try {
    const x = JSON.parse(globalThis.localStorage.getItem(KEY) ?? 'null') as { shop?: unknown; at?: unknown } | null
    const shop = parseShop(x?.shop)
    return shop && typeof x?.at === 'number' ? { shop, at: x.at } : null
  } catch { return null }
}
let known = read()
function keep(shop: Shop): void {
  known = { shop, at: Date.now() }
  if (isPersistent()) try { globalThis.localStorage.setItem(KEY, JSON.stringify(known)) } catch { /* спросим сервер в следующий раз */ }
}

export const getShop = (): Shop | null => known?.shop ?? null
export const isPlus = (s: Shop | null, date: string): boolean => !!s && (s.mine || (s.until !== null && s.until >= date))
export const hasPlus = (): boolean => isPlus(getShop(), today())
/** Показывать ли Плюс вообще. */
export const plusShown = (): boolean => getShop()?.on === true || hasPlus()

const canShop = (): boolean => NET_MODE === 'mock' || (NET_MODE === 'real' && inTelegram() && initData() !== '')
let mock: Shop = { on: TEST_PLUS !== null, month: 100, forever: 500, thanks: 50, mine: TEST_PLUS === 'mine', until: TEST_PLUS === 'month' ? today() : null }

interface Answer { status?: string; shop?: unknown; link?: string }
async function call(body: { act: 'state' } | { act: 'invoice'; item: ItemId }): Promise<Answer> {
  if (NET_MODE === 'mock') return body.act === 'state' ? { status: 'ok', shop: mock } : { status: 'ok', link: body.item }
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 10_000)
  try {
    const r = await fetch(`${DB.url}/functions/v1/mindloop-bot?shop=1`, { method: 'POST', body: JSON.stringify({ initData: initData(), ...body }), signal: ctl.signal })
    return r.ok ? ((await r.json()) as Answer) : {}
  } catch { return {} } finally { clearTimeout(timer) }
}

/** Спросить сервер. false — не ответил: остаётся то, что знали. */
export async function askShop(): Promise<boolean> {
  if (!canShop()) return false
  const r = await call({ act: 'state' })
  const shop = r.status === 'ok' ? parseShop(r.shop) : null
  if (!shop) return false
  keep(shop)
  shield()
  redraw()
  return true
}

/** ok — куплено; wait — звёзды списаны, но сервер ещё не ответил; cancel — передумал; gone — сейчас не продаётся; fail — не вышло. */
export type BuyResult = 'ok' | 'wait' | 'cancel' | 'gone' | 'fail'
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
export async function buy(item: ItemId): Promise<BuyResult> {
  const before = JSON.stringify([getShop()?.mine, getShop()?.until])
  const r = await call({ act: 'invoice', item })
  if (r.status === 'off' || r.status === 'owned') { await askShop(); return 'gone' }
  if (r.status !== 'ok' || !r.link) return 'fail'
  const how = NET_MODE === 'mock' ? mockPay(item) : await openInvoice(r.link)
  if (how === 'cancelled') return 'cancel'
  if (how !== 'paid' && how !== 'pending') return 'fail'
  if (item === 'thanks') return 'ok'
  for (let i = 0; i < 6; i++) { // Telegram сообщает о покупке боту отдельно, обычно за секунду
    if ((await askShop()) && JSON.stringify([getShop()?.mine, getShop()?.until]) !== before) return 'ok'
    await pause(1500)
  }
  return 'wait'
}
function mockPay(item: ItemId): 'paid' {
  if (item === 'forever') mock = { ...mock, mine: true }
  if (item === 'month') mock = { ...mock, until: '2099-01-01' }
  return 'paid'
}

/** Щит серии: с Плюсом сам прикрывает вчерашний пропуск, не чаще раза в неделю. */
let shielding = false
function shield(): void {
  if (shielding || !hasPlus() || hasConflict()) return
  const s = getSave()
  const day = shieldFor(Object.keys(s.days), s.shields, today())
  if (!day) return
  shielding = true // patch снова разошлёт «изменилось»
  patch({ shields: [...s.shields, day].slice(-60) })
  shielding = false
}

export function startPlus(): void {
  subscribe(shield)
  shield()
  if (canShop() && (NET_MODE === 'mock' || !known || Date.now() - known.at > FRESH_MS || known.at > Date.now())) void askShop()
}
