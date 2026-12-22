// Ход вызова дня: сохраняется после каждого ответа. Вышел — продолжаешь с того же места, данные ответы не меняются.
// Вызов доигрывается под своей датой, даже если наступила полночь по Минску.
import { CONFIG } from '../config'
import type { DayRecord, TaskResult } from './score'

export type StepId = 'yq' | 'find' | 'pairs' | 'capsule' | 'blink' | 'count' | 'recall'

/** Сколько ответов в шаге (в показе пар и в сборке капсулы ответов нет). */
export const STEP_TOTAL: Record<StepId, number> = { yq: CONFIG.pairs, find: CONFIG.rounds.find, pairs: 0, capsule: 0, blink: CONFIG.rounds.blink, count: CONFIG.rounds.count, recall: 1 }

/** Состав вызова: 2 — с «Капсулой на завтра» (версия 1.0), без поля — старый, с пятью парами «Вчерашнего». */
export const COMPOSITION = 2

/** Найди на месте → капсула → Где мигнуло → Счёт на лету. Перед этим один раз — пары, показанные ещё прошлой версией.
 *  Вызов, начатый в старой версии, доигрывается старым составом: показ пяти пар и проверка первой. */
export const stepsFor = (hadYesterday: boolean, v?: number): StepId[] => [
  ...(hadYesterday ? (['yq'] as StepId[]) : []),
  ...((v === COMPOSITION ? ['find', 'capsule', 'blink', 'count'] : ['find', 'pairs', 'blink', 'count', 'recall']) as StepId[]),
]

export interface Progress {
  /** Состав вызова, с которым его начали (см. COMPOSITION). */
  v?: number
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
  /** «Где мигнуло» сыграно по новым правилам. */
  blinkGen?: 2
  /** Раунд, на котором вышли: при возврате вместо него другой (`n` — шаг, `at` — номер раунда, `k` — который раз). */
  redo?: { n: number; at: number; k: number }
  /** Метка «Итогов теста»: 1 — первый вызов теста, 2 — следующие. */
  pt?: 1 | 2
}

export const startProgress = (date: string, hadYesterday: boolean): Progress => ({ v: COMPOSITION, date, hadYesterday, n: 0, done: 0, correct: 0, tasks: {}, yesterday: null })

export const currentStep = (p: Progress): StepId | undefined => stepsFor(p.hadYesterday, p.v)[p.n]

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
  if (step === 'blink') next.blinkGen = 2
  if (step === 'yq') next.yesterday = result
  if (step === 'recall') next.recall = result
  return { progress: next, finished: next.n >= stepsFor(p.hadYesterday, p.v).length }
}

const TIMED: readonly StepId[] = ['find', 'blink', 'count']
/** Вернулись в начатый вызов: раунд, который могли успеть увидеть, меняем на запасной. */
export function comeBack(p: Progress): Progress {
  const step = currentStep(p)
  if (!step || !TIMED.includes(step) || p.done >= STEP_TOTAL[step]) return p
  const same = p.redo?.n === p.n && p.redo.at === p.done
  return { ...p, redo: { n: p.n, at: p.done, k: same && p.redo ? p.redo.k + 1 : 1 } }
}

/** Есть ли в попытке хоть один ответ или пройденный шаг. */
export const isStarted = (p: Progress): boolean => p.n > 0 || p.done > 0

/** Доигрывание вне зачёта: запоминать пары «на завтра» уже незачем, такие шаги пропускаем. */
export function skipForOld(p: Progress): Progress {
  let x = p
  for (let s = currentStep(x); s === 'pairs' || s === 'capsule' || s === 'recall'; s = currentStep(x)) x = { ...x, n: x.n + 1, done: 0, correct: 0 }
  return x
}

export const toDayRecord = (p: Progress): DayRecord => ({
  date: p.date,
  tasks: p.tasks,
  yesterday: p.yesterday,
  memorized: p.v !== COMPOSITION, // пары прошлой версии спрашиваем назавтра по-старому; капсула живёт отдельно
  ...(p.recall ? { recall: p.recall } : {}),
  ...(p.blinkGen ? { blinkGen: p.blinkGen } : {}),
})
