import { sfx } from '../sound'
import { haptic } from '../telegram'

/** Мгновенная обратная связь на ответ: звук (если включён) и лёгкая вибрация в Telegram. */
export function feedback(ok: boolean): void {
  sfx(ok ? 'ok' : 'bad')
  haptic(ok ? 'success' : 'error')
}
