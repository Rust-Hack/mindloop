import { sfx } from '../sound'
import { haptic } from '../telegram'

let said: HTMLElement | null = null
/** Итог ответа для озвучки экрана (VoiceOver, TalkBack): галочку и крестик она не видит. На экране этой строки нет. */
function say(text: string): void {
  if (typeof document === 'undefined') return
  if (!said?.isConnected) {
    said = document.createElement('div')
    said.className = 'say'
    said.setAttribute('aria-live', 'polite')
    document.body.appendChild(said)
  }
  const el = said
  el.textContent = '' // два «Верно» подряд: без пустой паузы второе не прочитают
  setTimeout(() => { el.textContent = text }, 60)
}

/** Мгновенная обратная связь на ответ: звук (если включён) и лёгкая вибрация в Telegram. */
export function feedback(ok: boolean): void {
  sfx(ok ? 'ok' : 'bad')
  haptic(ok ? 'success' : 'error')
  say(ok ? 'Верно' : 'Неверно')
}
