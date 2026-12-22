// Тренировка: подбор заданий, ход занятия и «лесенка». Чистые функции без React: проверяются Vitest.
// Ход (блок, подход, ответы) пишется в сохранение после каждого ответа: вышел — продолжишь с того же места.
import { BLINK_GEN, COUNT_GEN, type CountGen } from './daily'
import { DOWN_BELOW, L_START, feed, type Decision, type Tried } from './ladder'
import { DEFAULT_DAYS } from './schedule'
import { addDays } from './dates'
import type { DayRecord } from './score'
import { FAMILY, PLAN_SIZE, POOL, SETS_PER_BLOCK, SHORT_PLAN_SIZE, setRounds, shortSets } from './tasks'
import type { SetRecord, TrainSession, TrainingData, Trial } from './trainTypes'

export const emptyTraining = (): TrainingData => ({ levels: {}, acc: {}, trials: {}, fitNo: {}, blocks: [], days: [...DEFAULT_DAYS], session: null, probe: null, done: [], short: [], lastPlan: [] })

/** Сохранённый уровень (нет записи — обычный старт). */
export const levelOf = (t: TrainingData, id: string): number => t.levels[id] ?? L_START
/** Уровень, на котором играем сейчас: сохранённый или, если идёт проба, — из подбора. */
export const playLevel = (t: TrainingData, id: string): number => { const x = t.trials[id]; return x?.on ? x.q : levelOf(t, id) }

const without = <T,>(r: Record<string, T>, id: string): Record<string, T> => Object.fromEntries(Object.entries(r).filter(([k]) => k !== id))
const pendingOf = (t: TrainingData, id: string): number => t.acc[id]?.t ?? 0
/** Начало блока: проба включается только здесь и только когда не осталось ответов на прежнем уровне — две сложности не смешиваем. */
export function arm(t: TrainingData, id: string): TrainingData {
  const x = t.trials[id]
  return !x || x.on || x.stale || pendingOf(t, id) > 0 ? t : { ...t, trials: { ...t.trials, [id]: { ...x, on: true } } }
}
/** Принять уровни из подбора. Сохранённые уровни не меняются: их проверит первое обычное решение «лесенки». */
export function accept(t: TrainingData, list: { id: string; q: number; s: number; fresh: boolean }[]): TrainingData {
  let trials = t.trials
  for (const x of list) trials = x.q === x.s ? without(trials, x.id) : { ...trials, [x.id]: { q: x.q, s: x.s, ...(x.fresh ? { fresh: true as const } : {}), ...(x.id === 'count' ? { gen: COUNT_GEN } : {}) } }
  return { ...t, trials }
}
/** До этого уровня варианты ответа в «Счёте» при любых правилах одни и те же. */
export const SAME_OPTIONS = 5
/** Варианты «Счёта» в этом подходе: пока уровень из подбора не проверен — те, с которыми его подбирали, иначе — занятия. */
export const countGen = (t: TrainingData): CountGen => { const x = t.trials.count; return (x?.on ? x.gen : undefined) ?? t.session?.gen ?? 1 }
/** Проба «Счёта», про которую неизвестно, с какими вариантами её подбирали: до первого ответа спрашиваем. */
export const trialChanged = (t: TrainingData, id: string): boolean => { const x = t.trials[id]; return id === 'count' && !!x && !x.gen && x.q > SAME_OPTIONS && !trialBegun(t, id) }
/** «Попробовать 15» после смены вариантов. */
export const keepTrial = (t: TrainingData, id: string): TrainingData => { const x = t.trials[id]; return x ? { ...t, trials: { ...t.trials, [id]: { ...x, gen: COUNT_GEN } } } : t }
/** Уже есть ответы на уровне из подбора: такую пробу доигрываем, отменить её нельзя. */
export function trialBegun(t: TrainingData, id: string): boolean {
  const s = t.session
  return !!t.trials[id]?.on && (pendingOf(t, id) > 0 || (!!s && !isFinished(s) && taskOf(s) === id && (s.done > 0 || !!s.palace)))
}
export const cancelTrial = (t: TrainingData, id: string): TrainingData => {
  const n = trialBegun(t, id) ? t : { ...t, trials: without(t.trials, id) }
  return n.session && isEmptyBlock(n.session) && taskOf(n.session) === id ? { ...n, session: { ...n.session, blockFrom: playLevel(n, id) } } : n
}
/** Уровень снизился, пока доигрывали начатое, а игрок всё равно хочет попробовать. */
export const renewTrial = (t: TrainingData, id: string): TrainingData => {
  const x = t.trials[id]
  if (!x) return t
  const { stale: _s, ...rest } = x
  void _s
  return { ...t, trials: { ...t.trials, [id]: { ...rest, s: levelOf(t, id) } } }
}
/** Обычное решение «лесенки», пока проба ждёт своей очереди: дорос до неё — проба не нужна, понизился — спросим заново. */
function reviseTrial(trials: Record<string, Trial>, id: string, level: number): Record<string, Trial> {
  const x = trials[id]
  if (!x || level === x.s) return trials
  if (level >= x.q) return without(trials, id)
  return { ...trials, [id]: level > x.s ? { ...x, s: level } : { ...x, stale: true } }
}

/** Вес задания при подборе: чем ниже уровень игрока, тем чаще; задание из прошлой тренировки — реже вдвое. */
export function weightOf(t: TrainingData, id: string): number {
  const w = 0.5 + (20 - levelOf(t, id)) / 10
  return t.lastPlan.includes(id) ? w * 0.5 : w
}

/** 4 разных задания из пула: выбор по весам без возвращения; первое — не то, которым кончилась прошлая тренировка. */
export function pickPlan(t: TrainingData, rng: () => number, pool: string[] = POOL): string[] {
  const left: string[] = [...pool]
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

/** Сколько верных подряд снимают «недавно ошибался». Допущение. */
const CLEAN = 10
/** Последний подход, на котором набралось 10 верных подряд без ошибок (обычно это один или два подхода). Всё, что было до него, — уже отработано. */
function lastClean(sets: SetRecord[]): number {
  for (let k = sets.length - 1; k >= 0; k--) {
    let n = 0
    for (let i = k; i >= 0 && n < CLEAN; i--) { const b = sets[i] as SetRecord; if (b.correct < b.total) break; n += b.correct }
    if (n >= CLEAN) return k
  }
  return -1
}
/** Где недавно ошибался чаще всего: вызовы и подходы за последние 7 дней, минимум две ошибки в задании. Нет такого — null.
 *  Не считаем неудачную пробу уровня из подбора и всё, что было до последних 10 верных подряд. Вызов того же дня отсекаем, только если точно знаем, что он был раньше. */
export function weakTask(t: TrainingData, days: Record<string, DayRecord>, today: string): string | null {
  const since = addDays(today, -6)
  const n = new Map<string, { bad: number; all: number }>()
  const add = (id: string, correct: number, total: number) => { const x = n.get(id) ?? { bad: 0, all: 0 }; n.set(id, { bad: x.bad + total - correct, all: x.all + total }) }
  const clean = new Map<string, SetRecord>()
  for (const id of new Set(t.blocks.map((b) => b.task))) {
    const sets = t.blocks.filter((b) => b.task === id && !b.back && (id !== 'blink' || b.gen === BLINK_GEN)) // ошибки прежнего «Где мигнуло» о новом ничего не говорят
    const k = lastClean(sets)
    if (k >= 0) clean.set(id, sets[k] as SetRecord)
    for (const b of sets.slice(k + 1)) if (b.date >= since && b.date <= today) add(id, b.correct, b.total)
  }
  const before = (id: string, date: string) => { const c = clean.get(id); return !!c && (date < c.date || (date === c.date && c.called === true)) }
  for (const d of Object.values(days)) if (d.date >= since && d.date <= today) for (const [id, r] of Object.entries(d.tasks)) if (!before(id, d.date) && (id !== 'blink' || d.blinkGen === BLINK_GEN)) add(id, r.correct, r.total)
  const list = [...n].filter(([id, x]) => x.bad >= 2 && (POOL as string[]).includes(id)).sort(([, a], [, b]) => b.bad / b.all - a.bad / a.all)
  return list[0]?.[0] ?? null
}

/** План короткой: первое задание — где недавно ошибался, второе — из другой группы, для разнообразия (`avoid` не берём). */
export function pickShort(t: TrainingData, weak: string | null, rng: () => number, avoid: string[] = []): string[] {
  const first = weak ?? (pickPlan(t, rng)[0] as string)
  const other = pickPlan(t, rng, POOL.filter((id) => FAMILY[id] !== FAMILY[first] && !avoid.includes(id)))
  return [first, ...other].slice(0, SHORT_PLAN_SIZE)
}

/** Заменить одно задание до начала занятия: вместо него — другое, которого в плане нет. В короткой — ещё и не из группы оставшегося: два задания всегда разные. */
export function swapTask(t: TrainingData, i: number, rng: () => number): TrainingData {
  const s = t.session
  if (!s || !isEmptyStart(s) || i < 0 || i >= s.plan.length) return t
  const plan = [...s.plan]
  const near = s.format === 'short' ? s.plan.filter((_, k) => k !== i).map((id) => FAMILY[id]) : []
  plan[i] = pickPlan(t, rng, POOL.filter((id) => !s.plan.includes(id) && !near.includes(FAMILY[id])))[0] as string
  const n = arm(t, plan[0] as string)
  return { ...n, session: { ...s, plan, blockFrom: playLevel(n, plan[0] as string) } }
}

export function newSession(kind: TrainSession['kind'], date: string, seed: string, plan: string[], t: TrainingData, format?: 'short'): TrainSession {
  return {
    ...(format ? { format } : {}), ...(kind === 'train' ? { gen: 2 as const } : {}),
    kind, id: `${date}:${seed}`, startedOn: date, seed, plan, block: 0, set: 0, done: 0, correct: 0,
    blockFrom: kind === 'train' ? playLevel(t, plan[0] as string) : 0, blockCorrect: 0, blockTotal: 0, log: [], partial: {},
  }
}

export const taskOf = (s: TrainSession): string => s.plan[s.block] as string
/** Сколько подходов в блоке; в тестовом режиме `short` — по одному. */
export const setsIn = (id: string, short: boolean, format?: 'short'): number => (short ? 1 : format === 'short' ? shortSets(id) : (SETS_PER_BLOCK[id] ?? 4))
export const seedOf = (s: TrainSession): string => `${s.seed}:${s.block}:${s.set}`

/** Записать ответ (лишние сверх числа попыток подхода не принимаются). */
export function recordAnswer(s: TrainSession, ok: boolean, rounds: number): TrainSession {
  if (s.done >= rounds) return s
  return { ...s, done: s.done + 1, correct: s.correct + (ok ? 1 : 0) }
}

/** Дата законченного занятия: короткое и полное записываются раздельно. */
const finishedOn = (t: TrainingData, s: TrainSession): Pick<TrainingData, 'done' | 'short'> => {
  const add = (list: string[]) => (list.includes(s.startedOn) ? list : [...list, s.startedOn])
  return s.format === 'short' ? { done: t.done, short: add(t.short) } : { done: add(t.done), short: t.short }
}

export interface SetOutcome { training: TrainingData; blockFinished: boolean; sessionFinished: boolean; moved: -1 | 0 | 1; decided: Decision | null; task: string; tried?: Tried }

/** Подходы неудачной пробы помечаем все: решение могло набраться за два коротких. */
function markBack(blocks: SetRecord[], task: string, q: number, answers: number): SetRecord[] {
  let left = answers
  const out = [...blocks]
  for (let i = out.length - 1; i >= 0 && left > 0; i--) {
    const b = out[i] as SetRecord
    if (b.task !== task) continue
    if (b.level !== q) break
    out[i] = { ...b, back: true }
    left -= b.total
  }
  return out
}

/** Закрыть подход: «лесенка» решает про уровень, подход пишется в историю, ход идёт дальше. `called` — вызов этого дня уже сыгран. */
export function completeSet(t: TrainingData, date: string, short = false, called = false): SetOutcome {
  const s0 = t.session
  if (!s0 || s0.kind !== 'train') return { training: t, blockFinished: false, sessionFinished: false, moved: 0, decided: null, task: '' }
  const { palace: _p, ...rest } = s0
  void _p
  const s: Omit<TrainSession, 'palace'> = { ...rest }
  const task = taskOf(s)
  const x = t.trials[task]?.on ? (t.trials[task] as Trial) : null
  const level = playLevel(t, task)
  const fed = feed({ level, pending: t.acc[task] ?? { c: 0, t: 0 } }, s.correct, s.done)
  let decided = fed.decided
  let tried: Tried | undefined
  let levels = t.levels
  let trials = t.trials
  if (x && decided) {
    // Первое решение на уровне из подбора: от 80% верных он принят, меньше — возвращаемся на сохранённый без лишнего минуса.
    const back = x.q > x.s && decided.correct / decided.total < DOWN_BELOW
    tried = { q: x.q, s: x.s, back }
    if (back) decided = { ...decided, level: x.s, moved: 0 }
    trials = without(trials, task)
    // Новое задание, вернулись на обычный старт: записи уровня так и нет.
    levels = back && x.fresh ? t.levels : { ...t.levels, [task]: decided.level }
  } else if (!x) {
    levels = { ...t.levels, [task]: fed.level }
    if (decided) trials = reviseTrial(trials, task, fed.level)
  }
  const kept = !!tried && !tried.back
  if (tried?.back) s.back = tried.q
  const base: TrainingData = {
    ...t,
    levels,
    trials,
    acc: { ...t.acc, [task]: fed.pending },
    blocks: [
      ...(tried?.back && decided ? markBack(t.blocks, task, level, decided.total - s.done) : t.blocks),
      { date, task, level, correct: s.correct, total: s.done, ...(kept ? { fit: true as const } : {}), ...(tried?.back ? { back: true as const } : {}), ...(called ? { called: true as const } : {}), ...(task === 'count' ? { gen: countGen(t) } : task === 'blink' ? { gen: BLINK_GEN } : {}) },
    ],
  }
  const more = { moved: tried?.back ? (0 as const) : fed.moved, decided, task, ...(tried ? { tried } : {}) }
  const bc = s.blockCorrect + s.correct
  const bt = s.blockTotal + s.done
  const lastSet = s.set + 1 >= setsIn(task, short, s.format)
  if (!lastSet) {
    return { training: { ...base, session: { ...s, set: s.set + 1, done: 0, correct: 0, blockCorrect: bc, blockTotal: bt } }, blockFinished: false, sessionFinished: false, ...more }
  }
  const { back, ...clean } = s
  const log = [...s.log, { task, correct: bc, total: bt, from: s.blockFrom, to: playLevel(base, task), ...(back ? { back } : {}) }]
  const lastBlock = s.block + 1 >= s.plan.length
  if (lastBlock) {
    return {
      training: { ...base, session: { ...clean, log, done: 0, correct: 0, blockCorrect: 0, blockTotal: 0 }, ...finishedOn(base, s), lastPlan: s.plan },
      blockFinished: true, sessionFinished: true, ...more,
    }
  }
  const nextTask = s.plan[s.block + 1] as string
  const armed = arm(base, nextTask)
  return {
    training: { ...armed, session: { ...clean, block: s.block + 1, set: 0, done: 0, correct: 0, blockFrom: playLevel(armed, nextTask), blockCorrect: 0, blockTotal: 0, log } },
    blockFinished: true, sessionFinished: false, ...more,
  }
}

export const sessionRounds = (t: TrainingData): number => {
  const s = t.session
  return s ? setRounds(taskOf(s), playLevel(t, taskOf(s))) : 0
}

/** Закончено ли занятие (все блоки пройдены; итог ещё не закрыт). */
export const isFinished = (s: TrainSession): boolean => s.log.length >= s.plan.length
/** Открыли и не ответили ни разу: такое занятие не считается начатым и нигде не хранится. */
export const isEmptyStart = (s: TrainSession): boolean => s.block === 0 && s.set === 0 && s.done === 0 && s.log.length === 0 && Object.keys(s.partial).length === 0 && !s.palace
/** Блок открыт, но ни одного ответа в нём ещё нет. */
const isEmptyBlock = (s: TrainSession): boolean => s.set === 0 && s.done === 0 && !s.palace
/** Начатая тренировка, которую можно продолжить (законченная и пустая — нет). */
export const activeTrain = (t: TrainingData): TrainSession | null => (t.session && t.session.kind === 'train' && !isFinished(t.session) && !isEmptyStart(t.session) ? t.session : null)
export const isProbeFinished = (s: TrainSession): boolean => s.block >= s.plan.length
export const activeProbe = (t: TrainingData): TrainSession | null => (t.probe && !isProbeFinished(t.probe) && !isEmptyStart(t.probe) ? t.probe : null)
/** Завершить раньше: пройденные блоки остаются в истории и в подборе следующего плана, но днём тренировки это не считается. */
export const endEarly = (t: TrainingData): TrainingData => ({ ...t, session: null, lastPlan: t.session && t.session.log.length > 0 ? t.session.log.map((l) => l.task) : t.lastPlan })
