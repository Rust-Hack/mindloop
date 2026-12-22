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
  initDataUnsafe?: { user?: { first_name?: string }; chat_instance?: string; start_param?: string }
  CloudStorage?: {
    getItem(key: string, cb: (err: unknown, value?: string) => void): void
    setItem(key: string, value: string, cb?: (err: unknown, ok?: boolean) => void): void
  }
  ready(): void
  expand(): void
  disableVerticalSwipes?: () => void
  requestFullscreen?: () => void
  openTelegramLink?: (url: string) => void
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

function loadScript(): Promise<void> {
  return new Promise((resolve) => {
    const s = document.createElement('script')
    const timer = setTimeout(resolve, 4000) // не ждём вечно: игра должна открыться
    s.src = SCRIPT_URL
    s.onload = s.onerror = () => {
      clearTimeout(timer)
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
  const p = a.themeParams ?? {}
  const root = document.documentElement
  root.dataset.theme = a.colorScheme ?? '' // по нему index.css берёт цвет кнопок и ссылок
  const map: Record<string, string | undefined> = {
    '--bg': p.bg_color,
    '--text': p.text_color,
    '--hint': p.hint_color,
    // Кнопки всегда в цветах героя (бирюза), не в цвете темы Telegram — решение владельца 01.12.2026
    '--card': p.secondary_bg_color,
  }
  for (const [k, v] of Object.entries(map)) if (v) root.style.setProperty(k, v)
}

/** Запускать один раз при старте. Вне Telegram ничего не делает. */
export async function initTelegram(
  hash: string = globalThis.location?.hash ?? '',
  search: string = globalThis.location?.search ?? '',
): Promise<boolean> {
  if (!isTelegramUrl(hash, search)) return false
  if (!app()) await loadScript()
  const a = app()
  if (!a) return false
  try {
    a.ready()
    a.expand()
    a.disableVerticalSwipes?.()
    const mobile = /^(ios|android|android_x)$/.test(a.platform ?? '')
    const v8 = a.isVersionAtLeast?.('8.0') ?? false
    if (mobile && v8 && !a.isFullscreen) a.requestFullscreen?.()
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

export type HapticKind = 'light' | 'medium' | 'heavy' | 'success' | 'error'

/** Лёгкая вибрация. Вне Telegram — тихо ничего. */
export function haptic(kind: HapticKind = 'light'): void {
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

/** «Поделиться»: в Telegram — окно выбора чата, иначе системное меню, иначе копирование ссылки. */
export async function share(url: string, text: string): Promise<ShareResult> {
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
    await navigator.clipboard.writeText(text)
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

/** Облачное хранилище Telegram: одно и то же на телефоне и на компьютере. Нет хранилища, ошибка или 2 секунды тишины — null. */
export function cloudGet(key: string): Promise<string | null> {
  const cs = app()?.CloudStorage
  if (!cs) return Promise.resolve(null)
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 2000)
    try {
      cs.getItem(key, (err, value) => { clearTimeout(timer); resolve(err || !value ? null : value) })
    } catch {
      clearTimeout(timer)
      resolve(null)
    }
  })
}

export function cloudSet(key: string, value: string): void {
  try { app()?.CloudStorage?.setItem(key, value) } catch { /* облако — удобство, не условие */ }
}
