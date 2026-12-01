// Хранилище: localStorage под ключом mindloop.v1.
// Любое чтение и запись — в try/catch: в приватном режиме или без места localStorage может падать.
// Игра должна работать и без него: тогда данные живут в памяти до закрытия страницы.
// Ключ v1 хранит всю игру; версия схемы — поле `schema`. Поля «под будущее» (тренировка, копилка, замер)
// уже есть и пока пустые: добавлять их позже можно без переписывания.
import type { Progress } from './lib/progress'
import type { DayRecord, TaskResult } from './lib/score'
import { emptyTraining } from './lib/training'
import type { BlockLog, PalaceSave, ProbeRecord, SetRecord, TrainSession, TrainingData } from './lib/trainTypes'

export const STORAGE_KEY = 'mindloop.v1'
/** Схема 2 (версия 0.3): тренировка с уровнями, ходом и днями; замер. Схема 1 (0.2) читается и дополняется запасными значениями. */
export const SCHEMA = 2

export interface SaveData {
  v: 1
  schema: number
  /** Сыгранные дни вызова: дата → итог. Серия, график и «Вчерашнее» считаются из этого. */
  days: Record<string, DayRecord>
  soundOn: boolean
  /** Ход незаконченного вызова дня (сохраняется после каждого ответа). null — нет начатого. */
  progress: Progress | null
  /** Каким заданиям уже показали «Как играть». */
  seenHowTo: Record<string, boolean>
  /** Версия 0.3: уровни тренировки по заданиям (1..20), история подходов, дни, начатое занятие. */
  training: TrainingData
  /** Версия 3: карточки «Копилки» с коробками Лейтнера. */
  cards: unknown[]
  /** Версия 0.3: результаты контрольного замера (раз в 4 недели). */
  probes: ProbeRecord[]
}

export const emptySave = (): SaveData => ({
  v: 1, schema: SCHEMA, days: {}, progress: null, soundOn: true, seenHowTo: {},
  training: emptyTraining(), cards: [], probes: [],
})

let memory: SaveData | null = null
let persist = true

/** Работает ли localStorage на самом деле (в приватном режиме запись может падать). */
export function storageWorks(): boolean {
  if (!persist) return false
  try {
    const k = `${STORAGE_KEY}.probe`
    globalThis.localStorage.setItem(k, '1')
    globalThis.localStorage.removeItem(k)
    return true
  } catch {
    return false
  }
}

/** Тестовый режим (?test=1): ничего не читаем и не пишем в localStorage. */
export function setPersistence(on: boolean): void {
  persist = on
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x : 0)

function parseResult(x: unknown): TaskResult | null {
  return isObj(x) ? { correct: num(x.correct), total: num(x.total) } : null
}

function parseDay(date: string, x: unknown): DayRecord | null {
  if (!isObj(x)) return null
  const tasks: DayRecord['tasks'] = {}
  if (isObj(x.tasks)) for (const id of ['find', 'blink', 'count'] as const) {
    const r = parseResult(x.tasks[id])
    if (r) tasks[id] = r
  }
  const rec = parseResult(x.recall)
  return { date, tasks, yesterday: parseResult(x.yesterday), memorized: x.memorized === true, ...(rec ? { recall: rec } : {}) }
}

function parseResult2(x: unknown): TaskResult | undefined {
  return isObj(x) ? parseResult(x) ?? undefined : undefined
}

function parseProgress(x: unknown): Progress | null {
  if (!isObj(x) || typeof x.date !== 'string') return null
  const tasks: DayRecord['tasks'] = {}
  if (isObj(x.tasks)) for (const id of ['find', 'blink', 'count'] as const) {
    const r = parseResult(x.tasks[id])
    if (r) tasks[id] = r
  }
  const recall = parseResult2(x.recall)
  return {
    date: x.date, hadYesterday: x.hadYesterday === true, n: num(x.n), done: num(x.done), correct: num(x.correct),
    tasks, yesterday: parseResult(x.yesterday), ...(recall ? { recall } : {}),
  }
}

const str = (x: unknown): string => (typeof x === 'string' ? x : '')
const nums = (x: unknown): number[] => (Array.isArray(x) ? x.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)) : [])
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((n): n is string => typeof n === 'string') : [])

function parseSet(x: unknown): SetRecord | null {
  if (!isObj(x) || typeof x.task !== 'string') return null
  return { date: str(x.date), task: x.task, level: num(x.level), correct: num(x.correct), total: num(x.total) }
}
function parseLog(x: unknown): BlockLog | null {
  if (!isObj(x) || typeof x.task !== 'string') return null
  return { task: x.task, correct: num(x.correct), total: num(x.total), from: num(x.from), to: num(x.to) }
}
function parsePalace(x: unknown): PalaceSave | null {
  if (!isObj(x) || (x.phase !== 'show' && x.phase !== 'wait' && x.phase !== 'recall')) return null
  return { phase: x.phase, i: num(x.i), waitEnd: num(x.waitEnd), results: Array.isArray(x.results) ? x.results.map((r) => r === true) : [] }
}
function parseSession(x: unknown): TrainSession | null {
  if (!isObj(x) || (x.kind !== 'train' && x.kind !== 'probe')) return null
  const plan = strs(x.plan)
  if (plan.length === 0) return null
  return {
    kind: x.kind, id: str(x.id), startedOn: str(x.startedOn), seed: str(x.seed), plan, block: num(x.block), set: num(x.set),
    done: num(x.done), correct: num(x.correct), blockFrom: num(x.blockFrom), blockCorrect: num(x.blockCorrect), blockTotal: num(x.blockTotal),
    log: Array.isArray(x.log) ? x.log.map(parseLog).filter((l): l is BlockLog => !!l) : [],
    partial: isObj(x.partial) ? (x.partial as TrainSession['partial']) : {},
    ...(parsePalace(x.palace) ? { palace: parsePalace(x.palace) as PalaceSave } : {}),
  }
}
/** Тренировка: из схемы 1 (в ней были только пустые `levels` и `blocks`) берём, что подходит, остальное — запасные значения. */
function parseTraining(x: unknown): TrainingData {
  const base = emptyTraining()
  if (!isObj(x)) return base
  const levels: Record<string, number> = {}
  if (isObj(x.levels)) for (const [k, v] of Object.entries(x.levels)) if (typeof v === 'number' && v >= 1 && v <= 20) levels[k] = Math.round(v)
  const acc: TrainingData['acc'] = {}
  if (isObj(x.acc)) for (const [k, v] of Object.entries(x.acc)) if (isObj(v)) acc[k] = { c: num(v.c), t: num(v.t) }
  const days = nums(x.days).filter((d) => d >= 0 && d <= 6)
  return {
    levels, acc,
    blocks: Array.isArray(x.blocks) ? x.blocks.map(parseSet).filter((b): b is SetRecord => !!b) : [],
    days: Array.isArray(x.days) ? [...new Set(days)] : base.days,
    session: parseSession(x.session),
    done: strs(x.done),
    lastPlan: strs(x.lastPlan),
  }
}
function parseProbe(x: unknown): ProbeRecord | null {
  if (!isObj(x) || typeof x.date !== 'string') return null
  const rec: ProbeRecord = { date: x.date, index: num(x.index) }
  if (isObj(x.stop)) rec.stop = { acc: num(x.stop.acc), rt: num(x.stop.rt), hits: num(x.stop.hits), misses: num(x.stop.misses), falseAlarms: num(x.stop.falseAlarms), total: num(x.stop.total) }
  if (isObj(x.rulefind)) rec.rulefind = { acc: num(x.rulefind.acc), secs: num(x.rulefind.secs), hits: num(x.rulefind.hits), falsePicks: num(x.rulefind.falsePicks), missed: num(x.rulefind.missed), targets: num(x.rulefind.targets), boards: num(x.rulefind.boards) }
  if (isObj(x.back)) rec.back = { span: num(x.back.span), tries: num(x.back.tries) }
  return rec
}

function parse(raw: string | null): SaveData | null {
  if (!raw) return null
  try {
    const x: unknown = JSON.parse(raw)
    if (!isObj(x) || x.v !== 1) return null
    const base = emptySave()
    const days: Record<string, DayRecord> = {}
    if (isObj(x.days)) for (const [k, v] of Object.entries(x.days)) {
      const d = parseDay(k, v)
      if (d) days[k] = d
    }
    return {
      ...base,
      schema: SCHEMA,
      days,
      progress: parseProgress(x.progress),
      soundOn: x.soundOn !== false,
      seenHowTo: isObj(x.seenHowTo) ? Object.fromEntries(Object.entries(x.seenHowTo).map(([k, v]) => [k, v === true])) : {},
      training: parseTraining(x.training),
      cards: Array.isArray(x.cards) ? x.cards : [],
      probes: Array.isArray(x.probes) ? x.probes.map(parseProbe).filter((p): p is ProbeRecord => !!p) : [],
    }
  } catch {
    return null
  }
}

const clone = (s: SaveData): SaveData => structuredClone(s)

export function loadSave(): SaveData {
  if (persist) {
    try {
      const parsed = parse(globalThis.localStorage.getItem(STORAGE_KEY))
      if (parsed) {
        memory = parsed
        return clone(parsed)
      }
    } catch {
      // хранилища нет или оно закрыто — берём память
    }
  }
  return clone(memory ?? emptySave())
}

/** Записывает целиком. true — если дошло до localStorage. В память пишем всегда. */
export function writeSave(next: SaveData): boolean {
  memory = clone(next)
  if (!persist) return false
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    return true
  } catch {
    return false
  }
}

export function updateSave(patch: Partial<Omit<SaveData, 'v'>>): boolean {
  return writeSave({ ...loadSave(), ...patch, v: 1 })
}

/** Только для проверок. */
export function resetMemoryForTests(): void {
  memory = null
  persist = true
}
