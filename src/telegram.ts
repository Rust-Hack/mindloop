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
  ready(): void
  expand(): void
  disableVerticalSwipes?: () => void
  requestFullscreen?: () => void
  openTelegramLink?: (url: string) => void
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
  root.dataset.theme = a.colorScheme ?? ''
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
  return true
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

export type ShareResult = 'telegram' | 'native' | 'copy' | 'none'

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
  } catch {
    // человек закрыл меню или браузер не дал — пробуем копирование
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`)
    return 'copy'
  } catch {
    return 'none'
  }
}
