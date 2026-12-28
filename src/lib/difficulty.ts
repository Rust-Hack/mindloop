// Сложность вызова дня зависит от дня недели и одинакова у всех: понедельник легче всего, воскресенье труднее всего
// (как кроссворды в газетах). Подстройки под игрока в вызове нет, иначе квадраты друзей нельзя сравнивать.
// Решение ночью 02.12.2026; числа — Допущение, подкрутить после игры владельца и друзей.
// Уровень — тот же 1–20, что в «Мини-игры и правила подстройки»; параметры заданий берутся по нему.
import { weekdayNumber } from './dates'

/** День недели (0 — воскресенье) → уровень. */
export const LEVEL_BY_WEEKDAY: Record<number, number> = { 1: 6, 2: 7, 3: 8, 4: 9, 5: 10, 6: 12, 0: 14 }
export const LABEL_BY_WEEKDAY: Record<number, string> = { 1: 'лёгкий', 2: 'лёгкий', 3: 'средний', 4: 'средний', 5: 'непростой', 6: 'трудный', 0: 'очень трудный' }

/** С этого уровня — суббота и воскресенье: новичку говорим, что день трудный, а понедельник легче. */
export const WEEKEND_LEVEL = 12
export const levelForDate = (date: string): number => LEVEL_BY_WEEKDAY[weekdayNumber(date)] as number
export const difficultyLabel = (date: string): string => LABEL_BY_WEEKDAY[weekdayNumber(date)] as string
