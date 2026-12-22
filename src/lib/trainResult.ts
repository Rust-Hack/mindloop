// Итог тренировки словами: результат каждого задания отдельно, без общего процента по разным уровням. Чистые функции: проверяются Vitest.
import { changeText } from './levels'
import { TITLE } from './tasks'
import { SAME_OPTIONS } from './training'
import type { BlockLog, SetRecord, TrainingData } from './trainTypes'

/** Подходы этого блока и последний подход перед ними. */
export function setsOf(t: TrainingData, l: BlockLog): { mine: SetRecord[]; prev: SetRecord | undefined } {
  const all = t.blocks.filter((b) => b.task === l.task)
  let n = 0
  let i = all.length
  while (i > 0 && n < l.total) n += (all[--i] as SetRecord).total
  return { mine: all.slice(i), prev: all[i - 1] }
}

export interface Step { level: number; correct: number; total: number }
/** Уровни блока по порядку; подходы подряд на одном уровне — одной строкой. */
export function stepsOf(sets: SetRecord[]): Step[] {
  const out: Step[] = []
  for (const s of sets) {
    const last = out[out.length - 1]
    if (last && last.level === s.level) out[out.length - 1] = { level: s.level, correct: last.correct + s.correct, total: last.total + s.total }
    else out.push({ level: s.level, correct: s.correct, total: s.total })
  }
  return out
}
export const stepText = (s: Step): string => `Уровень ${s.level} — ${s.correct} из ${s.total}`

/** Строка под заданием. Уровней больше двух — их показываем свёрнуто (`more`), в строке остаётся, что дальше. */
export function resultLine(t: TrainingData, l: BlockLog, harder: boolean): { text: string; more: Step[] } {
  const steps = stepsOf(setsOf(t, l).mine)
  const next = `Дальше уровень ${l.to}.`
  const more = steps.length > 2 ? steps : []
  if (l.total > 0 && l.correct === l.total) return { text: `Все ответы верны. ${next}${harder ? ' Попробовать сложнее?' : ''}`, more }
  if (more.length > 0) return { text: next, more }
  const [a, b] = steps
  return { text: [a ? `${stepText(a)}.` : '', b ? `На уровне ${b.level} — ${b.correct} из ${b.total}.` : '', next].filter(Boolean).join(' '), more }
}

/** Можно ли сравнивать два подхода: в «Счёте» с 6-го уровня варианты ответа менялись, поэтому нужны известные и одинаковые правила; «Где мигнуло» сменило правила в 1.5. */
export const sameRules = (a: SetRecord, b: SetRecord): boolean => 
  a.task === 'blink' ? a.gen === b.gen
    : a.task !== 'count' || (a.level <= SAME_OPTIONS && b.level <= SAME_OPTIONS) || (a.gen !== undefined && a.gen === b.gen)

/** Одна настоящая перемена: что стало труднее и как справился, или последний подход рядом с прошлым разом. Без вывода «стал лучше». */
export function factLine(t: TrainingData, log: BlockLog[]): string {
  const rows = log.flatMap((l) => {
    const { mine, prev } = setsOf(t, l)
    const top = mine[mine.length - 1]
    return top && prev && sameRules(prev, top) ? [{ id: l.task, top, prev }] : []
  })
  for (const { id, top, prev } of rows) {
    const text = changeText(id, prev.level, top.level)
    if (text && top.correct / top.total >= 0.8) return `${TITLE[id]}: ${text.charAt(0).toLowerCase()}${text.slice(1)} Верно ${top.correct} из ${top.total}.`
  }
  const same = rows.find(({ top, prev }) => prev.level === top.level && prev.total === top.total)
  return same ? `${TITLE[same.id]} · последний подход на уровне ${same.top.level}. Сейчас ${same.top.correct} из ${same.top.total}, в прошлый раз ${same.prev.correct} из ${same.prev.total}.` : ''
}
