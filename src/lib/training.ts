// Тренировка: подбор заданий, ход занятия и «лесенка». Чистые функции без React: проверяются Vitest.
// Ход (блок, подход, ответы) пишется в сохранение после каждого ответа: вышел — продолжишь с того же места.
import { L_START, feed, type Decision } from './ladder'
import { DEFAULT_DAYS } from './schedule'
import { PLAN_SIZE, POOL, SETS_PER_BLOCK, setRounds } from './tasks'
import type { TrainSession, TrainingData } from './trainTypes'

export const emptyTraining = (): TrainingData => ({ levels: {}, acc: {}, blocks: [], days: [...DEFAULT_DAYS], session: null, done: [], lastPlan: [] })

export const levelOf = (t: TrainingData, id: string): number => t.levels[id] ?? L_START

/** Вес задания при подборе: чем ниже уровень игрока, тем чаще; задание из прошлой тренировки — реже вдвое. */
export function weightOf(t: TrainingData, id: string): number {
  const w = 0.5 + (20 - levelOf(t, id)) / 10
  return t.lastPlan.includes(id) ? w * 0.5 : w
}

/** 4 разных задания из пула: выбор по весам без возвращения; первое — не то, которым кончилась прошлая тренировка. */
export function pickPlan(t: TrainingData, rng: () => number): string[] {
  const left: string[] = [...POOL]
  const plan: string[] = []
  while (plan.length < PLAN_SIZE && left.length) {
    const total = left.reduce((s, id) => s + weightOf(t, id), 0)
    let x = rng() * total
    let k = 0
    for (; k < left.length - 1; k++) { x -= weightOf(t, left[k] as string); if (x < 0) break }
    plan.push(left.splice(k, 1)[0] as string)
  }
  const lastTask = t.lastPlan[t.lastPlan.length - 1]
  if (plan.length > 1 && plan[0] === lastTask) [plan[0], plan[1]] = [plan[1] as string, plan[0] as string]
  return plan
}

export function newSession(kind: TrainSession['kind'], date: string, seed: string, plan: string[], t: TrainingData): TrainSession {
  return {
    kind, id: `${date}:${seed}`, startedOn: date, seed, plan, block: 0, set: 0, done: 0, correct: 0,
    blockFrom: kind === 'train' ? levelOf(t, plan[0] as string) : 0, blockCorrect: 0, blockTotal: 0, log: [], partial: {},
  }
}

export const taskOf = (s: TrainSession): string => s.plan[s.block] as string
/** Сколько подходов в блоке; в тестовом режиме `short` — по одному. */
export const setsIn = (id: string, short: boolean): number => (short ? 1 : (SETS_PER_BLOCK[id] ?? 4))
export const seedOf = (s: TrainSession): string => `${s.seed}:${s.block}:${s.set}`

/** Записать ответ (лишние сверх числа попыток подхода не принимаются). */
export function recordAnswer(s: TrainSession, ok: boolean, rounds: number): TrainSession {
  if (s.done >= rounds) return s
  return { ...s, done: s.done + 1, correct: s.correct + (ok ? 1 : 0) }
}

export interface SetOutcome { training: TrainingData; blockFinished: boolean; sessionFinished: boolean; moved: -1 | 0 | 1; decided: Decision | null; task: string }

/** Закрыть подход: «лесенка» решает про уровень, подход пишется в историю, ход идёт дальше. */
export function completeSet(t: TrainingData, date: string, short = false): SetOutcome {
  const s0 = t.session
  if (!s0 || s0.kind !== 'train') return { training: t, blockFinished: false, sessionFinished: false, moved: 0, decided: null, task: '' }
  const { palace: _p, ...s } = s0
  void _p
  const task = taskOf(s)
  const level = levelOf(t, task)
  const fed = feed({ level, pending: t.acc[task] ?? { c: 0, t: 0 } }, s.correct, s.done)
  const base: TrainingData = {
    ...t,
    levels: { ...t.levels, [task]: fed.level },
    acc: { ...t.acc, [task]: fed.pending },
    blocks: [...t.blocks, { date, task, level, correct: s.correct, total: s.done }],
  }
  const bc = s.blockCorrect + s.correct
  const bt = s.blockTotal + s.done
  const lastSet = s.set + 1 >= setsIn(task, short)
  if (!lastSet) {
    return { training: { ...base, session: { ...s, set: s.set + 1, done: 0, correct: 0, blockCorrect: bc, blockTotal: bt } }, blockFinished: false, sessionFinished: false, moved: fed.moved, decided: fed.decided, task }
  }
  const log = [...s.log, { task, correct: bc, total: bt, from: s.blockFrom, to: fed.level }]
  const lastBlock = s.block + 1 >= s.plan.length
  if (lastBlock) {
    return {
      training: { ...base, session: { ...s, log, done: 0, correct: 0, blockCorrect: 0, blockTotal: 0 }, done: base.done.includes(s.startedOn) ? base.done : [...base.done, s.startedOn], lastPlan: s.plan },
      blockFinished: true, sessionFinished: true, moved: fed.moved, decided: fed.decided, task,
    }
  }
  const nextTask = s.plan[s.block + 1] as string
  return {
    training: { ...base, session: { ...s, block: s.block + 1, set: 0, done: 0, correct: 0, blockFrom: levelOf(base, nextTask), blockCorrect: 0, blockTotal: 0, log } },
    blockFinished: true, sessionFinished: false, moved: fed.moved, decided: fed.decided, task,
  }
}

export const sessionRounds = (t: TrainingData): number => {
  const s = t.session
  return s ? setRounds(taskOf(s), levelOf(t, taskOf(s))) : 0
}

/** Закончено ли занятие (все блоки пройдены; итог ещё не закрыт). */
export const isFinished = (s: TrainSession): boolean => s.log.length >= s.plan.length
/** Начатая тренировка, которую можно продолжить (законченная — нет). */
export const activeTrain = (t: TrainingData): TrainSession | null => (t.session && t.session.kind === 'train' && !isFinished(t.session) ? t.session : null)
export const isProbeFinished = (s: TrainSession): boolean => s.block >= s.plan.length
export const activeProbe = (s: TrainSession | null): TrainSession | null => (s && s.kind === 'probe' && !isProbeFinished(s) ? s : null)
