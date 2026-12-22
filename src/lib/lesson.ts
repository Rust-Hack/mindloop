// Урок «Копилки»: посмотрел две карточки — сразу проверил себя. Чистые функции без React.
// Проверка в день знакомства расписание не двигает: карточка всё равно придёт завтра. План Mindloop 1.4, раздел 2.
import type { CardState, SetId } from './piggy'

/** Первый ответ на вопрос урока: вспомнил сам, узнал из вариантов, угадал, не вспомнил. */
export type First = 'self' | 'pick' | 'guess' | 'miss'
export const FIRSTS: First[] = ['self', 'pick', 'guess', 'miss']

/** Черновик урока на один день. Только id и отметки, текстов карточек в нём нет. */
export interface Lesson {
  day: string
  /** Первый ответ по карточке: потом не переписывается. */
  first: Record<string, First>
  /** Повтор трудной: true — вспомнил, false — снова нет. */
  again: Record<string, boolean>
  /** Вопрос, на котором уже открыли ответ или варианты: после перезапуска он не станет «вспомнил сам». */
  open?: { id: string; how: Open }
}
export type Open = 'shown' | 'opts'
export const emptyLesson = (day: string): Lesson => ({ day, first: {}, again: {} })
export const lessonOn = (l: Lesson | undefined, day: string): Lesson => (l?.day === day ? l : emptyLesson(day))

/** С чем познакомился сегодня, по порядку. Берём из самих карточек, поэтому знакомства из прошлой версии игры тоже видны. */
export const metToday = (cards: CardState[], date: string, sets?: SetId[]): CardState[] =>
  cards.filter((c) => c.seen === 1 && c.last === date && (!sets || sets.includes(c.set)))

export const isHard = (f: First | undefined): boolean => f === 'guess' || f === 'miss'
export const unasked = (met: string[], l: Lesson): string[] => met.filter((id) => !l.first[id])
/** Трудные, которые так и не вспомнил. */
export const hardLeft = (met: string[], l: Lesson): string[] => met.filter((id) => isHard(l.first[id]) && l.again[id] !== true)
/** Трудные, к которым в этом уроке ещё не возвращались. */
export const toRetry = (met: string[], l: Lesson): string[] => met.filter((id) => isHard(l.first[id]) && l.again[id] === undefined)

export type Step = { kind: 'intro' | 'ask' | 'retry' | 'warm'; id: string } | { kind: 'pause' } | { kind: 'sum' }
export interface Where {
  met: string[]
  /** Новые, которые ещё не показали. */
  news: string[]
  lesson: Lesson
  /** Какой вопрос был на экране последним: тот же самый сразу не повторяем. */
  last: string | null
  /** После скольких знакомств уже отдыхали. */
  rested: number
  /** Разминка перед повтором уже была. */
  warmed: boolean
}
/** Что показать дальше: пара знакомств → два вопроса → следующая пара → трудные ещё раз → итог. */
export function nextStep(w: Where): Step {
  const { met, news, lesson, last } = w
  const i = met.findIndex((id) => !lesson.first[id])
  if (i >= 0 && (news.length === 0 || met.length >= 2 * (Math.floor(i / 2) + 1))) return { kind: 'ask', id: met[i] as string }
  if (news.length > 0) return i < 0 && met.length > w.rested ? { kind: 'pause' } : { kind: 'intro', id: news[0] as string }
  const hard = toRetry(met, lesson)
  if (hard.length === 0) return { kind: 'sum' }
  const other = hard.find((id) => id !== last)
  if (other) return { kind: 'retry', id: other }
  const warm = w.warmed ? undefined : met.find((id) => id !== last)
  return warm ? { kind: 'warm', id: warm } : { kind: 'sum' }
}

export interface Tally { met: number; asked: number; self: number; pick: number; hard: number; again: number }
/** Итог урока: по одному исходу на вопрос; удачи со второй попытки — отдельно. */
export function tally(met: string[], l: Lesson): Tally {
  const n = (f: (x: First) => boolean) => met.filter((id) => l.first[id] && f(l.first[id] as First)).length
  return { met: met.length, asked: met.length - unasked(met, l).length, self: n((x) => x === 'self'), pick: n((x) => x === 'pick'), hard: n(isHard), again: met.filter((id) => isHard(l.first[id]) && l.again[id] === true).length }
}

/** Знакомые карточки для тренировки без зачёта: сначала сегодняшние трудные, потом недавние. */
export function knownFor(cards: CardState[], sets: SetId[], date: string, n = 4): CardState[] {
  const hard = (c: CardState) => (c.last === date && c.again ? 0 : 1)
  return cards.filter((c) => sets.includes(c.set) && !(c.seen === 1 && c.last === date)).sort((a, b) => hard(a) - hard(b) || (a.last < b.last ? 1 : a.last > b.last ? -1 : a.id < b.id ? -1 : 1)).slice(0, n)
}
