// Друзья: данные игрока и чистые функции (без сети и без React). Проверяется Vitest.
import { CONFIG } from '../config'
import { plural } from './dates'
import { TASKS, dayShare, squareFor, type DayRecord, type Square } from './score'

export interface FriendsCache { day: string; played: number; total: number }
export interface FriendsData {
  /** null — ещё не спрашивали; true — согласился; false — «Не сейчас» (позже можно включить в «Друзьях»). */
  on: boolean | null
  /** Личность: случайный номер и секрет (секрет знает только этот игрок и его облако Telegram). Пусто, пока друзья не включены. */
  device: string
  secret: string
  name: string
  /** Имя сменили без связи: на сервере ещё старое, досылаем при следующей связи. */
  nameDue?: true
  /** Мой код приглашения (после регистрации на сервере). Пусто — ещё не зарегистрирован. */
  invite: string
  /** С какого дня результаты можно отправлять: день, когда человек согласился. Прошлые дни не уходят никогда. */
  since: string
  /** Чаты Telegram, где человек сам разрешил показывать результат (номер чата из Telegram, без названия). */
  chats: string[]
  /** За какие дни результат уже ушёл на сервер (последние 14). */
  sent: string[]
  /** Код приглашения из ссылки, на которое ещё не ответили. Само не принимается никогда: только «Добавить» на экране приглашения. */
  pending: string
  /** Последние известные «сыграли N из M» — чтобы главный экран не ждал сеть. */
  cache: FriendsCache | null
  /** Короткая новость для главного экрана: «Новый друг: Боря». */
  notice: string
}

export const emptyFriends = (): FriendsData => ({ on: null, device: '', secret: '', name: '', invite: '', since: '', chats: [], sent: [], pending: '', cache: null, notice: '' })

export const NAME_MAX = 24

/** Имя до 24 знаков: убираем лишнее, схлопываем пробелы. Как на сервере (там ещё проверка на плохие слова). */
export const cleanName = (s: string): string => s.replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)

const CODE: Record<Square, string> = { green: 'g', yellow: 'y', red: 'r', none: 'n' }
const EMOJI: Record<string, string> = { g: '🟩', y: '🟨', r: '🟥', n: '⬜' }

/** Три квадрата вызова дня строкой из g y r n. «Вчерашнее» не входит: его нет у всех, сравнивать честно можно только три задания. */
export const squaresCode = (d: DayRecord): string => TASKS.map((t) => CODE[squareFor(d.tasks[t.id])]).join('')
export const squaresEmoji = (code: string | null): string => (code ?? '').split('').map((c) => EMOJI[c] ?? '⬜').join('')

/** Процент верных за вызов, целое 0..100. */
export function sharePercent(d: DayRecord): number | null {
  const s = dayShare(d)
  return s === null ? null : Math.round(s * 100)
}

/** Обычная ссылка на игру, без приглашения: её несёт результат дня. */
export const gameLink = (): string => CONFIG.tgAppLink || CONFIG.link

/** Ссылка-приглашение: `…?startapp=f<код>`. Нет ссылки на бота — ссылка на сайт без кода. */
export function inviteLink(code: string): string {
  const base = CONFIG.tgAppLink
  if (!base) return CONFIG.link
  return code ? `${base}=f${code}` : base
}

/** Дни, за которые результат ещё не отправлен: сегодня и вчера (сервер принимает только их), но не раньше дня согласия `since`. */
export function unsentDays(days: Record<string, DayRecord>, sent: string[], today: string, yesterday: string, since = ''): DayRecord[] {
  return [yesterday, today].filter((k) => k >= since).map((k) => days[k]).filter((d): d is DayRecord => !!d && !sent.includes(d.date) && dayShare(d) !== null)
}

export function summaryLine(c: FriendsCache | null, today: string): string {
  if (!c || c.day !== today) return ''
  return c.total < 1 ? 'Пока в списке только ты' : c.played < 1 ? 'Сегодня из друзей ещё никто не играл' : `Сегодня ${plural(c.played, 'сыграл', 'сыграли', 'сыграли')} ${c.played} из ${c.total}`
}
