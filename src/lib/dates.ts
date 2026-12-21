// Даты — строками ГГГГ-ММ-ДД (по Минску, см. daily.ts). Считаем только в UTC, без часовых поясов телефона.

export const isDateKey = (s: string | null | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота']

/** «1 декабря, вторник» */
export function longDate(key: string): string {
  const dt = new Date(`${key}T00:00:00Z`)
  return `${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]}, ${WEEKDAYS[dt.getUTCDay()]}`
}

/** «1 декабря» */
export const dayMonth = (key: string): string => longDate(key).replace(/,.*/, '')

/** «01.12» */
export const shortDate = (key: string): string => `${key.slice(8, 10)}.${key.slice(5, 7)}`

/** Понедельник той недели, в которую попадает день. */
export function weekStart(key: string): string {
  const dow = (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7
  return addDays(key, -dow)
}

/** «день / дня / дней» */
export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10, m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}

/** «среда» — день недели для даты. */
export const weekdayName = (key: string): string => WEEKDAYS[new Date(`${key}T00:00:00Z`).getUTCDay()] as string

/** Номер дня недели: 0 — воскресенье, 1 — понедельник. */
export const weekdayNumber = (key: string): number => new Date(`${key}T00:00:00Z`).getUTCDay()
