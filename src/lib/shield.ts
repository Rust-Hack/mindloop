import { addDays, daysBetween } from './dates'

/** Щит работает не чаще раза в столько дней. */
export const SHIELD_EVERY = 7

/** Какой день прикрыть щитом сегодня: пропущен ровно вчерашний, до него была серия хотя бы из двух дней, и щит за неделю ещё не тратился. Иначе null. */
export function shieldFor(played: Iterable<string>, shields: string[], today: string): string | null {
  const set = new Set([...played, ...shields])
  const y = addDays(today, -1)
  if (set.has(y) || !set.has(addDays(y, -1)) || !set.has(addDays(y, -2))) return null
  return shields.some((s) => Math.abs(daysBetween(s, y)) < SHIELD_EVERY) ? null : y
}
/** Когда щит снова будет готов: null — готов уже сейчас. */
export function shieldReady(shields: string[], today: string): string | null {
  const last = [...shields].sort().at(-1)
  if (!last) return null
  const next = addDays(last, SHIELD_EVERY + 1) // прикрывает вчерашний день, поэтому на день позже
  return next > today ? next : null
}

/** Прошлые вызовы: сколько дней назад можно вернуться. */
export const PAST_DAYS = 30
export const pastDates = (today: string): string[] => Array.from({ length: PAST_DAYS }, (_, i) => addDays(today, -1 - i))
