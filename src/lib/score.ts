// Подсчёт квадратов, серии дней и текста для чата. Без React и без браузера: проверяется Vitest.
import { CONFIG } from '../config'
import { addDays, plural, shortDate } from './dates'

export type TaskId = 'find' | 'blink' | 'count'
export const TASKS: { id: TaskId; title: string; short: string }[] = [
  { id: 'find', title: 'Найди на месте', short: 'места' },
  { id: 'blink', title: 'Где мигнуло', short: 'внимание' },
  { id: 'count', title: 'Счёт на лету', short: 'счёт' },
]

export interface TaskResult { correct: number; total: number }
export interface DayRecord {
  date: string
  tasks: Partial<Record<TaskId, TaskResult>>
  /** Ответы на вчерашние пары; null — вчера пар не запоминал (или не играл). */
  yesterday: TaskResult | null
  /** Сегодняшние пары показаны: завтра по ним спросим. */
  memorized: boolean
  /** Проверка первой пары в тот же день (закрепление, в квадраты не входит). */
  recall?: TaskResult
  /** Правила «Где мигнуло» (BLINK_GEN). Нет метки — прежние: такие дни с новыми не сравниваем. */
  blinkGen?: 2
}

export type Square = 'green' | 'yellow' | 'red' | 'none'
export const SQUARE_EMOJI: Record<Square, string> = { green: '🟩', yellow: '🟨', red: '🟥', none: '⬜' }

export function squareFor(r: TaskResult | null | undefined): Square {
  if (!r || r.total <= 0) return 'none'
  const p = r.correct / r.total
  return p >= CONFIG.green ? 'green' : p >= CONFIG.yellow ? 'yellow' : 'red'
}

export const emojiFor = (r: TaskResult | null | undefined): string => SQUARE_EMOJI[squareFor(r)]

/** Доля верных за день по трём заданиям, 0..1; null, если нечего считать.
 *  «Вчерашнее» не входит: его нет в первый день и после пропуска, а дни с разным составом нельзя сравнивать. */
export function dayShare(d: DayRecord): number | null {
  const r = dayTotal(d)
  return r ? r.correct / r.total : null
}
/** То же числом: «16 из 20» по трём заданиям. */
export function dayTotal(d: DayRecord): TaskResult | null {
  const parts = TASKS.map((t) => d.tasks[t.id]).filter((x): x is TaskResult => !!x && x.total > 0)
  const total = parts.reduce((s, x) => s + x.total, 0)
  return total ? { correct: parts.reduce((s, x) => s + x.correct, 0), total } : null
}

/** «Места 5/6 · внимание 7/8 · счёт 4/6»; старые пары — только если их спрашивали. */
export function partsLine(d: DayRecord): string {
  const parts = TASKS.flatMap((t) => { const r = d.tasks[t.id]; return r ? [`${t.short} ${r.correct}/${r.total}`] : [] })
  if (d.yesterday) parts.push(`вчерашние пары ${d.yesterday.correct}/${d.yesterday.total}`)
  const s = parts.join(' · ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export interface StreakInfo {
  /** Серия сейчас (если сегодня ещё не играл, но вчера играл — она жива). */
  current: number
  /** Сыграно ли сегодня. */
  playedToday: boolean
  /** Лучшая серия за всё время. */
  best: number
  /** Если серия оборвалась: сколько дней она была и когда закончилась. */
  broken: { length: number; endedOn: string } | null
}

/** `shields` — пропущенные дни, которые прикрыл щит: серию не рвут, но и днём игры не считаются. */
export function streakInfo(playedDates: Iterable<string>, today: string, shields: string[] = []): StreakInfo {
  const set = new Set(playedDates)
  const sorted = [...new Set([...set, ...shields])].sort()
  const runs: { length: number; end: string }[] = []
  for (const d of sorted) {
    const last = runs[runs.length - 1]
    const next = !!last && addDays(last.end, 1) === d
    if (!set.has(d)) { if (next && last) last.end = d } else if (next && last) { last.length++; last.end = d } else runs.push({ length: 1, end: d })
  }
  const best = runs.reduce((m, r) => Math.max(m, r.length), 0)
  const playedToday = set.has(today)
  const lastRun = runs[runs.length - 1]
  const alive = !!lastRun && (lastRun.end === today || lastRun.end === addDays(today, -1))
  if (alive && lastRun) return { current: lastRun.length, playedToday, best, broken: null }
  return { current: 0, playedToday, best, broken: lastRun && lastRun.end < today ? { length: lastRun.length, endedOn: lastRun.end } : null }
}

export function streakText(s: StreakInfo): string {
  if (s.current > 0) return `Серия: ${s.current} ${plural(s.current, 'день', 'дня', 'дней')}`
  if (s.broken && s.broken.length > 1) return `Прошлая серия: ${s.broken.length} ${plural(s.broken.length, 'день', 'дня', 'дней')}. Сегодня можно начать новую.`
  return 'Серия: начнём сегодня'
}

/** Текст сообщения в чат: «Mindloop · 01.12 · 🟩🟨🟥 · вчерашнее 🟩 · серия 3» (ссылку добавляет отправка).
 *  Если «Вчерашнего» не было (первый день, пропуск), части «вчерашнее» в тексте нет. */
export function chatText(d: DayRecord, streak: number): string {
  const squares = TASKS.map((t) => emojiFor(d.tasks[t.id])).join('')
  const y = d.yesterday && d.yesterday.total > 0 ? ` · вчерашнее ${emojiFor(d.yesterday)}` : ''
  return `${CONFIG.name} · ${shortDate(d.date)} · ${squares}${y} · серия ${streak}`
}

/** Результат от 0 до 1 → поза: от 60% верных — подмигивает, ниже — «ой, почти». Порог совпадает с текстом «Неплохо» / «Бывает» на итоге. */
export const GOOD_SHARE = 0.6
export const poseFor = (share: number | null): 'wink' | 'oops' | null => (share === null ? null : share >= GOOD_SHARE ? 'wink' : 'oops')
