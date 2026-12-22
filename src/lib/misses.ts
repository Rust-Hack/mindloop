// Ошибки, которые можно разобрать: счёт и ряды. Хранятся только на телефоне, последние 40; в зачёт и уровень не влияют.
import type { CountProblem } from './daily'
import { addDays } from './dates'
import { nextKind, solveCount } from './explain'
import type { NextItem } from './next'

export interface Miss {
  id: string
  date: string
  /** Где ошибся: в вызове дня или в тренировке. */
  from: 'day' | 'train'
  level: number
  /** Время вышло (а не неверный ответ). */
  late: boolean
  /** Что выбрал; null — не успел. */
  picked: string | null
  count?: CountProblem
  next?: NextItem
  /** «Счёт» в тренировке: с какими вариантами был пример. Нет метки — неизвестно. */
  gen?: 1 | 2
  /** Уже разобрал. */
  done?: boolean
  /** Метка «Итогов теста»: 1 — разбор начат, 2 — закончен. */
  pt?: 1 | 2
}
export const MISSES_KEPT = 40
export const addTo = (list: Miss[], m: Miss): Miss[] => [...list, m].slice(-MISSES_KEPT)

const groupOf = (m: Miss): string => (m.count ? solveCount(m.count).trick : m.next ? nextKind(m.next) : '')

/** Одна ошибка для разбора: из самой частой группы за последние дни, в ней — последняя. */
export function missToReview(list: Miss[], today: string, days = 1, from?: Miss['from']): Miss | null {
  const since = addDays(today, 1 - days)
  const fit = list.filter((m) => !m.done && m.date >= since && m.date <= today && (!from || m.from === from))
  const n = new Map<string, number>()
  for (const m of fit) n.set(groupOf(m), (n.get(groupOf(m)) ?? 0) + 1)
  const top = Math.max(0, ...n.values())
  return [...fit].reverse().find((m) => n.get(groupOf(m)) === top) ?? null
}
