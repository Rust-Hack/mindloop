// Итог тренировки словами: результат каждого задания отдельно, без общего процента по разным уровням. Чистые функции: проверяются Vitest.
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
