// Обёртка Telegram Mini App без сторонних пакетов.
// Официальный скрипт подгружается только внутри Telegram (в адресе есть tgWebAppData):
// в обычном браузере игра работает так же, просто без вибрации и «поделиться» через Telegram.

const SCRIPT_URL = 'https://telegram.org/js/telegram-web-app.js'

interface TgSafeArea { top: number; bottom: number; left: number; right: number }
interface TgWebApp {
  platform?: string
  isFullscreen?: boolean
  isVersionAtLeast?: (v: string) => boolean
  safeAreaInset?: TgSafeArea
  contentSafeAreaInset?: TgSafeArea
  themeParams?: Record<string, string | undefined>
  colorScheme?: 'light' | 'dark'
  initDataUnsafe?: { user?: { first_name?: string; allows_write_to_pm?: boolean }; chat_instance?: string; start_param?: string }
  CloudStorage?: {
    getItem(key: string, cb: (err: unknown, value?: string) => void): void
    setItem(key: string, value: string, cb?: (err: unknown, ok?: boolean) => void): void
  }
  ready(): void
  expand(): void
  disableVerticalSwipes?: () => void
  requestFullscreen?: () => void
  lockOrientation?: () => void
  initData?: string
  requestWriteAccess?: (cb: (ok: boolean) => void) => void
  addToHomeScreen?: () => void
  checkHomeScreenStatus?: (cb: (status: string) => void) => void
  openTelegramLink?: (url: string) => void
  openInvoice?: (url: string, cb: (status: string) => void) => void
  setHeaderColor?: (c: string) => void
  setBackgroundColor?: (c: string) => void
  setBottomBarColor?: (c: string) => void
  BackButton?: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void }
  onEvent?: (name: string, cb: () => void) => void
  HapticFeedback?: {
    impactOccurred(style: string): void
    notificationOccurred(type: string): void
  }
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp }
  }
}

/** Мы внутри Telegram? Смотрим на адрес: Telegram кладёт туда tgWebAppData. */
export function isTelegramUrl(hash: string, search: string): boolean {
  return /tgWebAppData=/.test(hash + search)
}

function app(): TgWebApp | null {
  try {
    return globalThis.window?.Telegram?.WebApp ?? null
  } catch {
    return null
  }
}

export const inTelegram = (): boolean => app() !== null

export const platform = (): string => (app()?.platform ?? 'web').toLowerCase().replace(/[^a-z_]/g, '').slice(0, 20)
/** Подписанная Telegram строка: по ней сервер узнаёт, кто открыл игру. */
export const initData = (): string => app()?.initData ?? ''
/** Боту уже можно писать этому человеку: он сам начинал с ним разговор. */
export const canWrite = (): boolean => app()?.initDataUnsafe?.user?.allows_write_to_pm === true
/** Telegram сам спрашивает, можно ли боту писать. Уже можно — окна нет. */
export const askWrite = (): Promise<boolean> => new Promise((done) => {
  const a = app()
  if (!a?.requestWriteAccess) return done(false)
  try { a.requestWriteAccess((ok) => done(ok === true)) } catch { done(false) }
})

/** Окно оплаты звёздами. Ответ Telegram: paid, cancelled, pending, failed. */
export const openInvoice = (url: string): Promise<string> => new Promise((done) => {
  const a = app()
  if (!a?.openInvoice || !(a.isVersionAtLeast?.('6.1') ?? false)) return done('failed')
  try { a.openInvoice(url, (s) => done(s)) } catch { done('failed') }
})

/** Можно ли поставить значок игры на главный экран телефона (Bot API 8.0). `unknown` — можно, но стоит ли уже, телефон не знает. */
export function homeIcon(cb: (canAdd: boolean) => void): void {
  const a = app()
  if (!a?.addToHomeScreen || !a.checkHomeScreenStatus || !(a.isVersionAtLeast?.('8.0') ?? false)) return cb(false)
  try { a.checkHomeScreenStatus((s) => cb(s === 'missed' || s === 'unknown')) } catch { cb(false) }
}
/** Telegram сам спросит подтверждение. */
export function addHomeIcon(): void {
  try { app()?.addToHomeScreen?.() } catch { /* старый клиент */ }
}

/** `late` — скрипт догрузился, когда ждать уже перестали. */
function loadScript(late: () => void): Promise<void> {
  return new Promise((resolve) => {
    const s = document.createElement('script')
    let gone = false
    const timer = setTimeout(() => { gone = true; resolve() }, 4000) // не ждём вечно: игра должна открыться
    s.src = SCRIPT_URL
    s.onload = s.onerror = () => {
      clearTimeout(timer)
      if (gone) late()
      resolve()
    }
    document.head.appendChild(s)
  })
}

function setInsets(): void {
  const a = app()
  if (!a) return
  const root = document.documentElement.style
  const set = (prefix: string, v?: TgSafeArea) => {
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      root.setProperty(`--${prefix}-${side}`, `${v?.[side] ?? 0}px`)
    }
  }
  // Telegram сам выставляет эти переменные в новых версиях; ставим и вручную — на случай старого клиента.
  set('tg-safe-area-inset', a.safeAreaInset)
  set('tg-content-safe-area-inset', a.contentSafeAreaInset)
}

function setTheme(): void {
  const a = app()
  if (!a) return
  const root = document.documentElement
  root.dataset.theme = a.colorScheme ?? '' // по нему index.css берёт цвет кнопок и ссылок
  // Из темы берём только «светлая или тёмная», цвета свои: игра выглядит одинаково у всех. Шапку и низ Telegram красим в тон.
  const bg = a.colorScheme === 'dark' ? '#0d1c20' : '#f2f7f6'
  for (const f of ['setHeaderColor', 'setBackgroundColor', 'setBottomBarColor'] as const) try { a[f]?.(bg) } catch { /* старый клиент */ }
}

/** Запускать один раз при старте. Вне Telegram ничего не делает. `ready` — Telegram подключён: сразу или с опозданием на медленной связи. */
export async function initTelegram(
  hash: string = globalThis.location?.hash ?? '',
  search: string = globalThis.location?.search ?? '',
  ready: () => void = () => {},
): Promise<boolean> {
  if (!isTelegramUrl(hash, search)) return false
  if (!app()) await loadScript(() => { if (setUp()) ready() })
  if (!setUp()) return false
  ready()
  return true
}
/** Игра сделана для телефона, который держат прямо: боком задания не помещаются. Telegram закрепляет то положение, что сейчас, поэтому ждём прямого. Планшет не трогаем. */
function keepUpright(): void {
  const lock = () => {
    if (innerWidth >= innerHeight || innerWidth >= 600) return
    removeEventListener('resize', lock)
    try { app()?.lockOrientation?.() } catch { /* старый клиент */ }
  }
  addEventListener('resize', lock)
  lock()
}

let done = false
function setUp(): boolean {
  if (done) return false
  const a = app()
  if (!a) return false
  done = true
  try {
    a.ready()
    a.expand()
    a.disableVerticalSwipes?.()
    const mobile = /^(ios|android|android_x)$/.test(a.platform ?? '')
    const v8 = a.isVersionAtLeast?.('8.0') ?? false
    if (mobile && v8 && !a.isFullscreen) a.requestFullscreen?.()
    if (mobile && v8) keepUpright()
  } catch {
    // старый клиент: без этих приёмов игра всё равно работает
  }
  setInsets()
  setTheme()
  for (const ev of ['safeAreaChanged', 'contentSafeAreaChanged', 'fullscreenChanged']) a.onEvent?.(ev, setInsets)
  a.onEvent?.('themeChanged', setTheme)
  syncBack() // экран с «Назад» мог открыться раньше, чем загрузился Telegram
  return true
}

/** Системная кнопка «Назад»: работает для верхнего из открытых экранов, на остальных спрятана. */
const backs: (() => void)[] = []
const goBack = (): void => backs[backs.length - 1]?.()
let wired = false
function syncBack(): void {
  try {
    const b = app()?.BackButton
    if (!b) return
    if (backs.length > 0) {
      if (!wired) { b.onClick(goBack); wired = true }
      b.show()
    } else if (wired) { b.offClick(goBack); wired = false; b.hide() }
  } catch {
    // старый клиент: остаётся кнопка на самом экране
  }
}
export function onBack(fn: () => void): () => void {
  backs.push(fn)
  syncBack()
  return () => { const i = backs.lastIndexOf(fn); if (i >= 0) backs.splice(i, 1); syncBack() }
}

let hapticOn = true
export const setHapticEnabled = (on: boolean): void => { hapticOn = on }

export type HapticKind = 'light' | 'medium' | 'heavy' | 'success' | 'error'

/** Лёгкая вибрация. Вне Telegram — тихо ничего. */
export function haptic(kind: HapticKind = 'light'): void {
  if (!hapticOn) return
  try {
    const h = app()?.HapticFeedback
    if (!h) return
    if (kind === 'success' || kind === 'error') h.notificationOccurred(kind)
    else h.impactOccurred(kind)
  } catch {
    // вибрация — приятная мелочь, не повод ломать игру
  }
}

/** `cancel` — человек закрыл системное меню: ничего не копируем и не отправляем. */
export type ShareResult = 'telegram' | 'native' | 'copy' | 'none' | 'cancel'

/** Наружу, в чат или буфер, — обычные пробелы: неразрывные нужны только на экране. */
const outside = (s: string): string => s.replace(/\u00a0/g, ' ')
/** «Поделиться»: в Telegram — окно выбора чата, иначе системное меню, иначе копирование ссылки. */
export async function share(url: string, said: string): Promise<ShareResult> {
  const text = outside(said)
  const a = app()
  if (a?.openTelegramLink) {
    try {
      a.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`)
      return 'telegram'
    } catch {
      // идём дальше
    }
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ url, text })
      return 'native'
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancel'
    // браузер не дал меню — пробуем копирование
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`)
    return 'copy'
  } catch {
    return 'none'
  }
}

/** Скопировать текст. false — буфер недоступен, пусть человек выделит сам. Ссылок и выбора получателя здесь нет нарочно. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(outside(text))
    return true
  } catch {
    return false
  }
}

/** Параметр запуска из ссылки `?startapp=…`: Telegram кладёт его в адрес (tgWebAppStartParam) и в initDataUnsafe.start_param. */
export function parseStartParam(hash: string, search: string, unsafe?: string | null): string | null {
  for (const part of [hash.replace(/^#/, ''), search.replace(/^\?/, '')]) {
    const v = new URLSearchParams(part).get('tgWebAppStartParam')
    if (v) return v
  }
  return unsafe || null
}

/** Код приглашения из параметра запуска: `f` и 10 знаков 0-9 a-f. Иначе null. */
export function inviteFromParam(p: string | null | undefined): string | null {
  const m = /^f([0-9a-f]{10})$/.exec(p ?? '')
  return m ? (m[1] as string) : null
}

export function startParam(): string | null {
  return parseStartParam(globalThis.location?.hash ?? '', globalThis.location?.search ?? '', app()?.initDataUnsafe?.start_param)
}

let learnTaken = false
/** Ссылка `?startapp=learn` открывает «Копилку» — один раз за запуск: перезагрузка страницы внутри игры снова туда не уводит. */
export function takeLearn(): boolean {
  if (learnTaken || startParam() !== 'learn') return false
  learnTaken = true
  try {
    if (sessionStorage.getItem('mindloop.learn')) return false
    sessionStorage.setItem('mindloop.learn', '1')
  } catch { /* нет хранилища — хватит отметки в памяти */ }
  return true
}

/** Номер чата, из которого открыта игра (chat_instance), только внутри Telegram. */
export function chatInstance(): string | null {
  const c = app()?.initDataUnsafe?.chat_instance
  return c ? String(c).slice(0, 64) : null
}

export function tgFirstName(): string {
  return app()?.initDataUnsafe?.user?.first_name ?? ''
}

/** Облачное хранилище Telegram: одно и то же на телефоне и на компьютере. ok: false — хранилища нет, ошибка или тишина дольше `ms`. */
export function cloudRead(key: string, ms = 2000): Promise<{ ok: true; value: string } | { ok: false }> {
  const cs = cloud()
  if (!cs) return Promise.resolve({ ok: false })
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ ok: false }), ms)
    try {
      cs.getItem(key, (err, value) => { clearTimeout(timer); resolve(err ? { ok: false } : { ok: true, value: value ?? '' }) })
    } catch {
      clearTimeout(timer)
      resolve({ ok: false })
    }
  })
}
export async function cloudGet(key: string): Promise<string | null> {
  const r = await cloudRead(key)
  return r.ok && r.value ? r.value : null
}
/** Облако есть с версии 6.9: в старых клиентах объект есть, но не работает. */
const cloud = () => { const a = app(); return a && (a.isVersionAtLeast?.('6.9') ?? true) ? (a.CloudStorage ?? null) : null }
export const hasCloud = (): boolean => cloud() !== null

export function cloudSet(key: string, value: string): void {
  try { cloud()?.setItem(key, value) } catch { /* облако — удобство, не условие */ }
}
/** То же, но с ответом: дошло ли. */
export function cloudWrite(key: string, value: string): Promise<boolean> {
  const cs = cloud()
  if (!cs) return Promise.resolve(false)
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 5000)
    try {
      cs.setItem(key, value, (err, ok) => { clearTimeout(timer); resolve(!err && ok !== false) })
    } catch {
      clearTimeout(timer)
      resolve(false)
    }
  })
}
