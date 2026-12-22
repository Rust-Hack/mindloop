// Список заданий тренировки: названия, сколько попыток в подходе и сколько подходов в блоке.
import { palaceLength } from './palace'
import type { TrainId } from './trainTypes'

export const POOL: TrainId[] = ['find', 'blink', 'shift', 'count', 'next', 'order', 'palace']
export const TITLE: Record<string, string> = {
  find: 'Найди на месте', blink: 'Где мигнуло', shift: 'Смена правил', count: 'Счёт на лету', next: 'Что дальше', order: 'Повтори порядок', palace: 'Дворец',
  stop: 'Стоп-сигнал', rulefind: 'Найди по правилу', back: 'Числа назад',
}
/** «Повторим счёт?» — задание, в котором недавно ошибался. */
export const REPEAT: Record<string, string> = { find: 'места', blink: 'вспышки', shift: 'смену правил', count: 'счёт', next: 'ряды', order: 'порядок', palace: 'маршрут' }
/** «Подобрать уровень вспышек». */
export const LEVEL_OF: Record<string, string> = { find: 'мест', blink: 'вспышек', shift: 'смены правил', count: 'счёта', next: 'рядов', order: 'порядка', palace: '«Дворца»' }
/** «До следующего занятия со счётом». */
export const WITH: Record<string, string> = { find: 'с местами', blink: 'со вспышками', shift: 'со сменой правил', count: 'со счётом', next: 'с рядами', order: 'с порядком', palace: 'с «Дворцом»' }
/** Ключ экрана «Как играть». */
export const HOWTO_OF: Record<string, string> = { find: 'find', blink: 'blink', shift: 'shift', count: 'count', next: 'next', order: 'order', palace: 'palace', stop: 'stop', rulefind: 'rulefind', back: 'back' }

/** Попыток в подходе: у «Повтори порядок» ряды долгие, у «Дворца» — весь маршрут. Оценка времени блока — Допущение. */
export function setRounds(id: string, level: number): number {
  if (id === 'order') return 5
  if (id === 'palace') return palaceLength(level)
  if (id === 'shift') return 20
  return 10
}
/** Подходов в блоке (у «Дворца» один маршрут: внутри него ещё минута отвлекающего счёта) (так блок выходит на 5–7 минут). */
export const SETS_PER_BLOCK: Record<string, number> = { find: 5, blink: 10, shift: 7, count: 6, next: 4, order: 8, palace: 1 }
export const BLOCK_MINUTES: Record<string, number> = { find: 5, blink: 5, shift: 5, count: 6, next: 6, order: 6, palace: 4 }
export const PLAN_SIZE = 4

/** «Короткая»: два разных задания, по два подхода (у «Дворца» — один маршрут). Ориентир 5 минут — Допущение, измерить на живых занятиях. */
export const SHORT_PLAN_SIZE = 2
export const shortSets = (id: string): number => (id === 'palace' ? 1 : 2)
/** На что задание: второе в короткой берём из другой группы. */
export const FAMILY: Record<string, 'memory' | 'attention' | 'thinking'> = { find: 'memory', order: 'memory', palace: 'memory', blink: 'attention', shift: 'attention', count: 'thinking', next: 'thinking' }
