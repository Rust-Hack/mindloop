// Ход вызова дня: сохраняется после каждого ответа. Вышел — продолжаешь с того же места, данные ответы не меняются.
// Вызов доигрывается под своей датой, даже если наступила полночь по Минску.
import { CONFIG } from '../config'
import type { DayRecord, TaskResult } from './score'

export type StepId = 'yq' | 'find' | 'pairs' | 'blink' | 'count' | 'recall'

/** Сколько ответов в шаге (в показе пар ответов нет). */
export const STEP_TOTAL: Record<StepId, number> = { yq: CONFIG.pairs, find: CONFIG.rounds.find, pairs: 0, blink: CONFIG.rounds.blink, count: CONFIG.rounds.count, recall: 1 }

/** Вопросы по вчерашним парам (если вчера пары запоминал) → Найди на месте → показ пар → Где мигнуло → Счёт на лету → проверка первой пары. */
export const stepsFor = (hadYesterday: boolean): StepId[] => [...(hadYesterday ? (['yq'] as StepId[]) : []), 'find', 'pairs', 'blink', 'count', 'recall']

export interface Progress {
  date: string
  hadYesterday: boolean
  /** Номер текущего шага. */
  n: number
  /** Сколько ответов в текущем шаге уже дано и сколько из них верных. */
  done: number
  correct: number
  tasks: DayRecord['tasks']
  yesterday: TaskResult | null
  recall?: TaskResult
}

export const startProgress = (date: string, hadYesterday: boolean): Progress => ({ date, hadYesterday, n: 0, done: 0, correct: 0, tasks: {}, yesterday: null })

export const currentStep = (p: Progress): StepId | undefined => stepsFor(p.hadYesterday)[p.n]

/** Записать ответ. Ответов сверх числа в шаге не принимаем (второй попытки нет). */
export function recordAnswer(p: Progress, ok: boolean): Progress {
  const step = currentStep(p)
  if (!step || p.done >= STEP_TOTAL[step]) return p
  return { ...p, done: p.done + 1, correct: p.correct + (ok ? 1 : 0) }
}

/** Закрыть текущий шаг: результат уходит в итог дня, берём следующий. */
export function completeStep(p: Progress): { progress: Progress; finished: boolean } {
  const step = currentStep(p)
  const total = step ? STEP_TOTAL[step] : 0
  const result: TaskResult = { correct: p.correct, total }
  const next: Progress = { ...p, n: p.n + 1, done: 0, correct: 0 }
  if (step === 'find' || step === 'blink' || step === 'count') next.tasks = { ...p.tasks, [step]: result }
  if (step === 'yq') next.yesterday = result
  if (step === 'recall') next.recall = result
  return { progress: next, finished: next.n >= stepsFor(p.hadYesterday).length }
}

export const toDayRecord = (p: Progress): DayRecord => ({
  date: p.date,
  tasks: p.tasks,
  yesterday: p.yesterday,
  memorized: true,
  ...(p.recall ? { recall: p.recall } : {}),
})
