// «Лесенка» сложности для тренировки (не для вызова дня): после каждых 10 попыток считаем долю верных.
// Больше 90% — уровень выше, меньше 80% — ниже, иначе тот же. Так доля верных держится около 85%.
// Правила — «Мини-игры и правила подстройки», раздел «Общее».
import type { Pending } from './trainTypes'

export const L_MIN = 1
export const L_MAX = 20
export const L_START = 4
export const LADDER_BLOCK = 10
export const UP_ABOVE = 0.9
export const DOWN_BELOW = 0.8

export const clampLevel = (n: number): number => Math.min(L_MAX, Math.max(L_MIN, Math.round(n)))

/** Новый уровень по доле верных за блок попыток. */
export function stepLevel(level: number, p: number): number {
  if (p > UP_ABOVE) return clampLevel(level + 1)
  if (p < DOWN_BELOW) return clampLevel(level - 1)
  return clampLevel(level)
}

export interface LadderState { level: number; pending: Pending }

/** Добавить ответы подхода. Когда набралось 10 и больше — решить и обнулить счётчик. */
export interface Decision { correct: number; total: number; level: number; moved: -1 | 0 | 1 }

export function feed(s: LadderState, correct: number, total: number): LadderState & { moved: -1 | 0 | 1; decided: Decision | null } {
  const c = s.pending.c + correct
  const t = s.pending.t + total
  if (t < LADDER_BLOCK) return { level: s.level, pending: { c, t }, moved: 0, decided: null }
  const level = stepLevel(s.level, c / t)
  const moved = level > s.level ? 1 : level < s.level ? -1 : 0
  return { level, pending: { c: 0, t: 0 }, moved, decided: { correct: c, total: t, level, moved } }
}

/** Проба уровня из подбора: q — пробовали, s — сохранённый; back — не подошёл, вернулись. */
export interface Tried { q: number; s: number; back: boolean }

/** Строка для игрока: почему уровень такой («9 из 10 — уровень 7 ↑»). После подбора — оставили его или вернулись. */
export function ladderNote(d: Decision, tried?: Tried): string {
  const head = `${d.correct} из ${d.total}`
  if (tried?.back) return `${head}. Вернулись на твой уровень ${tried.s}`
  if (tried) return `${head} на уровне ${tried.q}. ${d.level === tried.q ? `Оставляем ${tried.q}` : d.level > tried.q ? `Дальше уровень ${d.level}` : `Дальше уровень ${d.level}, полегче`}`
  if (d.moved > 0) return `${head} — уровень ${d.level} ↑`
  if (d.moved < 0) return `${head} — уровень ${d.level} ↓, следующий подход легче`
  return `${head} — держим уровень ${d.level}`
}
