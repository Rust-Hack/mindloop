// Хранилище: localStorage под ключом mindloop.v1.
// Любое чтение и запись — в try/catch: в приватном режиме или без места localStorage может падать.
// Игра должна работать и без него: тогда данные живут в памяти до закрытия страницы.
// Ключ v1 хранит всю игру; версия схемы — поле `schema`. Поля «под будущее» (тренировка, копилка, замер)
// уже есть и пока пустые: добавлять их позже можно без переписывания.
import type { Capsule, CapsuleAnswer, CapsuleDone, CapsulePair } from './lib/capsule'
import { isDateKey } from './lib/dates'
import { L_START } from './lib/ladder'
import { emptyFriends, NAME_MAX, type FriendsData } from './lib/friends'
import { ALL_GLYPHS } from './lib/glyphs'
import { FIRSTS, type First, type Lesson, type Open } from './lib/lesson'
import { SET_IDS, emptyPiggy, type CardState, type Dir, type PiggyData, type SetId } from './lib/piggy'
import { COMPOSITION, currentStep, type Progress } from './lib/progress'
import type { CountProblem } from './lib/daily'
import { MISSES_KEPT, type Miss } from './lib/misses'
import type { NextItem } from './lib/next'
import { PILOT_DAYS, newPilot, type FirstCapsule, type Pilot, type Runs, type Stop } from './lib/pilot'
import type { DayRecord, TaskResult } from './lib/score'
import { emptyTraining } from './lib/training'
import type { BlockLog, PalaceSave, ProbeRecord, SetRecord, TrainSession, TrainingData, Trial } from './lib/trainTypes'

export const STORAGE_KEY = 'mindloop.v1'
/** Схема 8 (версия 1.5): новые правила «Где мигнуло» — метка `blinkGen` у дня, прежний уровень этого задания снят. Схема 6 (версия 1.1): уровни на пробу после подбора (`training.trials`) и «Итоги теста» (`pilot`); обе части необязательны. Схема 5 (версия 1.0): «Капсула на завтра» — сама капсула, итоги прошлых и пара на возврат; у хода вызова появился состав `v`. Схема 4 (версия 0.6): друзья внутри игры (`friends`: личность, согласие, код приглашения). Схема 3 (версия 0.5): «Копилка» — карточки по коробкам и выбранные наборы. Схема 2 (0.3): тренировка с уровнями, ходом и днями; замер.
 *  Схема 1 (0.2) читается и дополняется запасными значениями. Старые поля при подъёме схемы не теряются. */
export const SCHEMA = 8

export interface SaveData {
  v: 1
  schema: number
  /** Сыгранные дни вызова: дата → итог. Серия, график и «Вчерашнее» считаются из этого. */
  days: Record<string, DayRecord>
  soundOn: boolean
  /** Ход незаконченного вызова дня (сохраняется после каждого ответа). null — нет начатого. */
  progress: Progress | null
  /** Недоигранный вызов прошлого дня: доигрывается вне зачёта, сегодняшнему не мешает. */
  old: Progress | null
  /** Каким заданиям уже показали «Как играть». */
  seenHowTo: Record<string, boolean>
  /** Версия 0.3: уровни тренировки по заданиям (1..20), история подходов, дни, начатое занятие. */
  training: TrainingData
  /** Версия 0.5: карточки «Копилки» с коробками Лейтнера (только те, на которые отвечал). */
  cards: CardState[]
  /** Версия 0.5: выбранные наборы и дневные счётчики «Копилки». */
  piggy: PiggyData
  /** Версия 0.3: результаты контрольного замера (раз в 4 недели). */
  probes: ProbeRecord[]
  /** Версия 1.0: капсула, которая ждёт открытия, итоги закрытых и пара, которая вернётся в следующую. */
  capsule: Capsule | null
  capsules: CapsuleDone[]
  carry: CapsulePair | null
  /** Сколько пар в новой капсуле (3 или 5) и предлагали ли уже перейти на пять. */
  capsuleSize: number
  capsuleAsked: boolean
  /** Версия 1.0: ошибки в счёте и рядах, которые можно разобрать (последние 40). */
  misses: Miss[]
  /** Версия 0.6: друзья. Личность (device + secret) создаётся при первом включении. */
  friends: FriendsData
  /** Версия 1.1: добровольный тест на 14 дней — только счётчики. null — теста нет. */
  pilot: Pilot | null
  /** Версия 1.6: вибрация и копия в облаке Telegram (`id` — номер этого телефона; null — копии нет), предлагали ли её включить. */
  hapticOn: boolean
  backup: { id: string } | null
  backupAsked: boolean
  /** Версия 1.8: напоминания бота включены (сам список — на сервере). */
  remind: boolean
  /** Прошлые вызовы, сыгранные без зачёта (Плюс): счёт по дням. */
  past: Record<string, TaskResult>
  /** Пропущенные дни, которые прикрыл щит серии (Плюс). */
  shields: string[]
}

export const emptySave = (): SaveData => ({
  v: 1, schema: SCHEMA, days: {}, progress: null, old: null, soundOn: true, seenHowTo: {},
  training: emptyTraining(), cards: [], piggy: emptyPiggy(), probes: [], capsule: null, capsules: [], carry: null, capsuleSize: 3, capsuleAsked: false, misses: [], friends: emptyFriends(), pilot: null,
  hapticOn: true, backup: null, backupAsked: false, remind: false, past: {}, shields: [],
})

let memory: SaveData | null = null
let persist = true
/** Что лежало в хранилище, когда мы последний раз его читали или писали. */
let lastRaw: string | null = null

/** Прошлое сохранение не прочиталось: начали заново, его копия лежит рядом. */
let broken = false
export const wasBroken = (): boolean => broken

/** Пишем ли вообще в хранилище (в тестовом режиме — нет). */
export const isPersistent = (): boolean => persist
/** Сохранение изменило другое окно игры: наше состояние устарело, записывать его поверх нельзя. */
export function changedOutside(): boolean {
  if (!persist) return false
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_KEY)
    return raw !== null && raw !== lastRaw
  } catch {
    return false
  }
}

/** Лежит ли в хранилище отчёт «Итогов теста». Прочитать не вышло — считаем, что лежит: «удалено» говорим только проверив. */
export function pilotStored(): boolean {
  if (!persist) return false
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_KEY)
    return raw !== null && !!(JSON.parse(raw) as { pilot?: unknown }).pilot
  } catch {
    return true
  }
}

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

const blinkMark = (x: unknown): { blinkGen?: 2 } => (x === 2 ? { blinkGen: 2 } : {})
function parseDay(date: string, x: unknown): DayRecord | null {
  if (!isObj(x)) return null
  const tasks: DayRecord['tasks'] = {}
  if (isObj(x.tasks)) for (const id of ['find', 'blink', 'count'] as const) {
    const r = parseResult(x.tasks[id])
    if (r) tasks[id] = r
  }
  const rec = parseResult(x.recall)
  return { date, tasks, yesterday: parseResult(x.yesterday), memorized: x.memorized === true, ...(rec ? { recall: rec } : {}), ...blinkMark(x.blinkGen) }
}

function parseResult2(x: unknown): TaskResult | undefined {
  return isObj(x) ? parseResult(x) ?? undefined : undefined
}

/** Метка «Итогов теста» на текущей попытке: 1 или 2. */
const mark = (x: unknown): { pt?: 1 | 2 } => (x === 1 || x === 2 ? { pt: x } : {})
function parseProgress(x: unknown): Progress | null {
  if (!isObj(x) || typeof x.date !== 'string' || !isDateKey(x.date)) return null
  const tasks: DayRecord['tasks'] = {}
  if (isObj(x.tasks)) for (const id of ['find', 'blink', 'count'] as const) {
    const r = parseResult(x.tasks[id])
    if (r) tasks[id] = r
  }
  const recall = parseResult2(x.recall)
  return {
    ...(x.v === COMPOSITION ? { v: COMPOSITION } : {}),
    date: x.date, hadYesterday: x.hadYesterday === true, n: num(x.n), done: num(x.done), correct: num(x.correct),
    tasks, yesterday: parseResult(x.yesterday), ...(recall ? { recall } : {}), ...blinkMark(x.blinkGen), ...mark(x.pt),
    ...(isObj(x.redo) ? { redo: { n: num(x.redo.n), at: num(x.redo.at), k: num(x.redo.k) } } : {}),
  }
}

const str = (x: unknown): string => (typeof x === 'string' ? x : '')
const nums = (x: unknown): number[] => (Array.isArray(x) ? x.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)) : [])
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((n): n is string => typeof n === 'string') : [])

const isLevel = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 20

/** С какими вариантами ответа был «Счёт»: чего не знаем, того не додумываем. */
const genMark = (x: unknown): { gen?: 1 | 2 } => (x === 1 || x === 2 ? { gen: x } : {})
function parseSet(x: unknown): SetRecord | null {
  if (!isObj(x) || typeof x.task !== 'string') return null
  return { date: str(x.date), task: x.task, level: num(x.level), correct: num(x.correct), total: num(x.total), ...(x.fit === true ? { fit: true as const } : {}), ...(x.back === true ? { back: true as const } : {}), ...(x.called === true ? { called: true as const } : {}), ...genMark(x.gen) }
}
function parseLog(x: unknown): BlockLog | null {
  if (!isObj(x) || typeof x.task !== 'string') return null
  return { task: x.task, correct: num(x.correct), total: num(x.total), from: num(x.from), to: num(x.to), ...(isLevel(x.back) ? { back: x.back } : {}) }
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
    ...(x.format === 'short' ? { format: 'short' as const } : {}), ...(x.gen === 2 ? { gen: 2 as const } : {}),
    kind: x.kind, id: str(x.id), startedOn: str(x.startedOn), seed: str(x.seed), plan, block: num(x.block), set: num(x.set),
    done: num(x.done), correct: num(x.correct), blockFrom: num(x.blockFrom), blockCorrect: num(x.blockCorrect), blockTotal: num(x.blockTotal),
    log: Array.isArray(x.log) ? x.log.map(parseLog).filter((l): l is BlockLog => !!l) : [],
    partial: isObj(x.partial) ? (x.partial as TrainSession['partial']) : {},
    ...(parsePalace(x.palace) ? { palace: parsePalace(x.palace) as PalaceSave } : {}),
    ...(isLevel(x.back) ? { back: x.back } : {}), ...(x.pt === 0 || x.pt === 1 ? { pt: x.pt } : {}),
  }
}
/** Проба уровня: целиком или никак — тогда просто играем на сохранённом. До схемы 7 варианты в «Счёте» были только прежние. */
function parseTrial(x: unknown, id: string, schema: number): Trial | null {
  if (!isObj(x) || !isLevel(x.q) || !isLevel(x.s) || x.q === x.s) return null
  const gen = id !== 'count' ? {} : schema < 7 ? { gen: 1 as const } : genMark(x.gen)
  return { q: x.q, s: x.s, ...gen, ...(x.fresh === true ? { fresh: true as const } : {}), ...(x.on === true ? { on: true as const } : {}), ...(x.stale === true ? { stale: true as const } : {}), ...(x.pt === 1 ? { pt: 1 as const } : {}) }
}
/** Тренировка: из схемы 1 (в ней были только пустые `levels` и `blocks`) берём, что подходит, остальное — запасные значения. */
function parseTraining(x: unknown, schema: number): TrainingData {
  const base = emptyTraining()
  if (!isObj(x)) return base
  const levels: Record<string, number> = {}
  if (isObj(x.levels)) for (const [k, v] of Object.entries(x.levels)) if (typeof v === 'number' && v >= 1 && v <= 20) levels[k] = Math.round(v)
  const acc: TrainingData['acc'] = {}
  if (isObj(x.acc)) for (const [k, v] of Object.entries(x.acc)) if (isObj(v)) acc[k] = { c: num(v.c), t: num(v.t) }
  const days = nums(x.days).filter((d) => d >= 0 && d <= 6)
  const trials: TrainingData['trials'] = {}
  if (isObj(x.trials)) for (const [k, v] of Object.entries(x.trials)) { const r = parseTrial(v, k, schema); if (r) trials[k] = r }
  const fitNo: Record<string, string> = {}
  if (isObj(x.fitNo)) for (const [k, v] of Object.entries(x.fitNo)) if (typeof v === 'string' && isDateKey(v)) fitNo[k] = v
  const s = parseSession(x.session)
  // до версии 1.0 начатый замер лежал в `session` вместе с тренировкой
  const probe = parseSession(x.probe) ?? s
  return {
    levels, acc, trials, fitNo,
    blocks: Array.isArray(x.blocks) ? x.blocks.map(parseSet).filter((b): b is SetRecord => !!b) : [],
    days: Array.isArray(x.days) ? [...new Set(days)] : base.days,
    session: s?.kind === 'train' ? s : null,
    probe: probe?.kind === 'probe' ? probe : null,
    done: strs(x.done),
    short: strs(x.short),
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

function parseCard(x: unknown): CardState | null {
  if (!isObj(x) || typeof x.id !== 'string' || !SET_IDS.includes(x.set as SetId) || typeof x.due !== 'string') return null
  const box = Math.round(num(x.box))
  if (box < 1 || box > 5) return null
  const extra = {
    ...Object.fromEntries((['self', 'pick', 'gap'] as const).filter((k) => typeof x[k] === 'number').map((k) => [k, count(x[k])])),
    ...(x.dir === 'fwd' || x.dir === 'rev' ? { dir: x.dir as Dir } : {}), ...(x.again === true ? { again: true as const } : {}),
  }
  return { id: x.id, set: x.set as SetId, box, due: x.due, seen: count(x.seen), last: str(x.last), ...extra }
}
function parseCards(x: unknown): CardState[] {
  if (!Array.isArray(x)) return []
  const byId = new Map<string, CardState>()
  for (const c of x.map(parseCard)) if (c) byId.set(c.id, c)
  return [...byId.values()]
}
function parsePiggy(x: unknown): PiggyData {
  if (!isObj(x)) return emptyPiggy()
  const sets = Array.isArray(x.sets) ? SET_IDS.filter((s) => (x.sets as unknown[]).includes(s)) : []
  return { sets, day: str(x.day), newDone: Math.max(0, Math.round(num(x.newDone))), revDone: Math.max(0, Math.round(num(x.revDone))), revOk: Math.max(0, Math.round(num(x.revOk))), ...parseLesson(x.lesson) }
}
/** Черновик урока. Испорчен — выбрасываем только его, карточки остаются. */
function parseLesson(x: unknown): { lesson?: Lesson } {
  if (!isObj(x) || !isDateKey(str(x.day)) || !isObj(x.first) || !isObj(x.again)) return {}
  const first = Object.fromEntries(Object.entries(x.first).filter((e): e is [string, First] => FIRSTS.includes(e[1] as First)))
  const again = Object.fromEntries(Object.entries(x.again).filter((e): e is [string, boolean] => typeof e[1] === 'boolean'))
  const o = x.open
  const open = isObj(o) && typeof o.id === 'string' && (o.how === 'shown' || o.how === 'opts') ? { open: { id: o.id, how: o.how as Open } } : {}
  return { lesson: { day: str(x.day), first, again, ...open } }
}

function parseFriends(x: unknown): FriendsData {
  const base = emptyFriends()
  if (!isObj(x)) return base
  const device = typeof x.device === 'string' && /^[0-9a-f-]{36}$/.test(x.device) ? x.device : ''
  const secret = typeof x.secret === 'string' && x.secret.length >= 16 && x.secret.length <= 128 ? x.secret : ''
  const ok = device !== '' && secret !== ''
  const c = isObj(x.cache) && typeof x.cache.day === 'string' ? { day: x.cache.day, played: Math.max(0, Math.round(num(x.cache.played))), total: Math.max(0, Math.round(num(x.cache.total))) } : null
  return {
    on: ok && x.on === true ? true : x.on === false ? false : null,
    device: ok ? device : '', secret: ok ? secret : '',
    name: str(x.name).slice(0, NAME_MAX), ...(ok && x.nameDue === true ? { nameDue: true as const } : {}),
    invite: ok && /^[0-9a-f]{10}$/.test(str(x.invite)) ? str(x.invite) : '',
    since: isDateKey(str(x.since)) ? str(x.since) : '',
    chats: [...new Set(strs(x.chats).filter((c) => /^[0-9A-Za-z_-]{1,64}$/.test(c)))].slice(-50),
    sent: strs(x.sent).slice(-14),
    pending: /^[0-9a-f]{10}$/.test(str(x.pending)) ? str(x.pending) : '',
    cache: c, notice: str(x.notice).slice(0, 80),
  }
}

const count = (x: unknown): number => Math.max(0, Math.round(num(x)))
const forecastOf = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? count(x) : null)
function parsePair(x: unknown): CapsulePair | null {
  if (!isObj(x) || !str(x.word) || !ALL_GLYPHS.includes(str(x.glyph))) return null
  return { word: str(x.word), glyph: str(x.glyph), ...(str(x.story) ? { story: str(x.story) } : {}), ...(x.back === true ? { back: true } : {}) }
}
/** Капсула целиком или никак: без пар или времени показа её не открыть. */
function parseCapsule(x: unknown): Capsule | null {
  if (!isObj(x) || !Array.isArray(x.pairs) || !isDateKey(str(x.day)) || !isDateKey(str(x.madeOn)) || num(x.madeAt) <= 0) return null
  const pairs = x.pairs.map(parsePair)
  if (pairs.length === 0 || pairs.some((p) => !p)) return null
  const answers: CapsuleAnswer[] = (Array.isArray(x.answers) ? x.answers : []).filter(isObj).slice(0, pairs.length)
    .map((a) => ({ glyph: ALL_GLYPHS.includes(str(a.glyph)) ? str(a.glyph) : null, hinted: a.hinted === true }))
  return {
    id: str(x.id) || str(x.day), day: str(x.day), madeOn: str(x.madeOn), madeAt: num(x.madeAt), pairs: pairs as CapsulePair[], answers, hintNow: x.hintNow === true,
    ...('forecast' in x ? { forecast: forecastOf(x.forecast) } : {}),
    ...(num(x.openedAt) > 0 ? { openedAt: num(x.openedAt) } : {}), ...(num(x.doneAt) > 0 ? { doneAt: num(x.doneAt) } : {}),
    ...(x.closed === true ? { closed: true as const } : {}), ...mark(x.pt),
  }
}
function parseCapsuleDone(x: unknown): CapsuleDone | null {
  if (!isObj(x) || !isDateKey(str(x.day)) || count(x.size) === 0) return null
  return { day: str(x.day), openedOn: str(x.openedOn), hours: count(x.hours), size: count(x.size), forecast: forecastOf(x.forecast), built: count(x.built), hinted: count(x.hinted), missed: count(x.missed), words: strs(x.words), ...(isDateKey(str(x.doneOn)) ? { doneOn: str(x.doneOn) } : {}) }
}

function parseCount(x: unknown): CountProblem | null {
  if (!isObj(x)) return null
  const terms = nums(x.terms), ops = strs(x.ops).filter((o): o is '+' | '−' => o === '+' || o === '−')
  return terms.length >= 2 && ops.length === terms.length - 1 && typeof x.answer === 'number' ? { terms, ops, answer: x.answer, options: nums(x.options) } : null
}
function parseNext(x: unknown): NextItem | null {
  if (!isObj(x) || (x.kind !== 'num' && x.kind !== 'glyph') || !str(x.answer)) return null
  const shown = strs(x.shown), steps = nums(x.steps), shapes = strs(x.shapes), colors = strs(x.colors)
  const ok = x.kind === 'num' ? steps.length > 0 : [...shown, str(x.answer)].every((g) => ALL_GLYPHS.includes(g)) && shapes.length > 0
  return ok && shown.length > 1 ? { kind: x.kind, shown, options: strs(x.options), answer: str(x.answer), ...(steps.length ? { steps } : {}), ...(shapes.length ? { shapes, colors } : {}) } : null
}
function parseMiss(x: unknown): Miss | null {
  if (!isObj(x) || !str(x.id) || !isDateKey(str(x.date))) return null
  const c = parseCount(x.count), n = parseNext(x.next)
  if (!c && !n) return null
  return { id: str(x.id), date: str(x.date), from: x.from === 'train' ? 'train' : 'day', level: Math.min(20, Math.max(1, count(x.level))), late: x.late === true, picked: typeof x.picked === 'string' ? x.picked : null, ...(c ? { count: c } : n ? { next: n } : {}), ...genMark(x.gen), ...(x.done === true ? { done: true } : {}), ...mark(x.pt) }
}

const STOPS: Stop[] = ['start', 'find', 'capsule', 'blink', 'count', 'done']
const parseRuns = (x: unknown): Runs => (isObj(x) ? { started: count(x.started), done: count(x.done), early: count(x.early) } : { started: 0, done: 0, early: 0 })
const perDay = (x: unknown, max = Infinity): number[] => { const a = Array.isArray(x) ? x : []; return Array.from({ length: PILOT_DAYS }, (_, i) => Math.min(max, count(a[i]))) }
const dayNum = (x: unknown): number => { const n = count(x); return n <= 60 ? n : 0 }
function parseFirst(x: unknown): FirstCapsule | null {
  if (!isObj(x) || dayNum(x.made) < 1 || dayNum(x.due) < 1) return null
  return { made: dayNum(x.made), due: dayNum(x.due), ...(x.ready === true ? { ready: true as const } : {}), ...(dayNum(x.open) ? { open: dayNum(x.open) } : {}), ...(dayNum(x.done) ? { done: dayNum(x.done) } : {}), ...(x.gone === true ? { gone: true as const } : {}) }
}
/** «Итоги теста»: берём только известные числа; без даты начала теста нет. Испорчено — отбрасываем только эту часть. */
function parsePilot(x: unknown): Pilot | null {
  if (!isObj(x) || !isDateKey(str(x.start))) return null
  const nums6 = <K extends string>(o: unknown, keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, count(isObj(o) ? o[k] : 0)])) as Record<K, number>
  const base = newPilot(str(x.start))
  const first = parseFirst(x.first)
  return {
    ...base,
    last: isDateKey(str(x.last)) && str(x.last) >= base.start ? str(x.last) : base.start,
    ...(x.over === true ? { over: true as const } : {}), ...(x.gap === true ? { gap: true as const } : {}),
    days: perDay(x.days, 1), later: perDay(x.later),
    calls: nums6(x.calls, ['started', 'answered', 'done']),
    ...(STOPS.includes(x.stop as Stop) ? { stop: x.stop as Stop } : {}),
    caps: nums6(x.caps, ['made', 'none', 'due', 'opened', 'nextDay', 'done', 'built', 'hinted', 'missed', 'asked']),
    week: [...new Set(nums(x.week).filter((d) => d >= 1 && d <= 7))],
    ...(first ? { first } : {}),
    fit: nums6(x.fit, ['started', 'done', 'taken', 'dropped', 'low', 'mid', 'high', 'all']),
    short: parseRuns(x.short), full: parseRuns(x.full),
    review: nums6(x.review, ['started', 'done']),
    piggy: isObj(x.piggy) ? { secs: Math.max(0, num(x.piggy.secs)), runs: count(x.piggy.runs) } : base.piggy,
  }
}

/** До схемы 8 «Где мигнуло» было другим заданием: уровень, подбор и начатый подход к новому не подходят. Начинаем с обычного старта, история остаётся. */
function newBlink(t: TrainingData): TrainingData {
  const drop = <T,>(r: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'blink'))
  const s = t.session
  const now = s && s.plan[s.block] === 'blink' ? { ...s, set: 0, done: 0, correct: 0, blockFrom: L_START, blockCorrect: 0, blockTotal: 0 } : s
  return { ...t, levels: drop(t.levels), acc: drop(t.acc), trials: drop(t.trials), fitNo: drop(t.fitNo), session: now }
}

/** Вызов, начатый до схемы 8 посреди «Где мигнуло»: ответы по прежним правилам к новым не прибавляем, это задание — сначала. */
const newBlinkStep = (p: Progress | null): Progress | null => (p && currentStep(p) === 'blink' ? { ...p, done: 0, correct: 0 } : p)

function parse(raw: string | null): SaveData | null {
  if (!raw) return null
  try {
    const x: unknown = JSON.parse(raw)
    if (!isObj(x) || x.v !== 1) return null
    const base = emptySave()
    const days: Record<string, DayRecord> = {}
    if (isObj(x.days)) for (const [k, v] of Object.entries(x.days)) {
      const d = isDateKey(k) ? parseDay(k, v) : null // испорченная дата не должна ронять весь экран
      if (d) days[k] = d
    }
    return {
      ...base,
      schema: SCHEMA,
      days,
      progress: num(x.schema) < 8 ? newBlinkStep(parseProgress(x.progress)) : parseProgress(x.progress),
      old: num(x.schema) < 8 ? newBlinkStep(parseProgress(x.old)) : parseProgress(x.old),
      soundOn: x.soundOn !== false,
      seenHowTo: isObj(x.seenHowTo) ? Object.fromEntries(Object.entries(x.seenHowTo).filter(([k]) => k !== 'blink' || num(x.schema) >= 8).map(([k, v]) => [k, v === true])) : {},
      training: num(x.schema) < 8 ? newBlink(parseTraining(x.training, num(x.schema))) : parseTraining(x.training, num(x.schema)),
      cards: parseCards(x.cards),
      piggy: parsePiggy(x.piggy),
      probes: Array.isArray(x.probes) ? x.probes.map(parseProbe).filter((p): p is ProbeRecord => !!p) : [],
      capsule: parseCapsule(x.capsule),
      capsules: Array.isArray(x.capsules) ? x.capsules.map(parseCapsuleDone).filter((c): c is CapsuleDone => !!c) : [],
      carry: parsePair(x.carry),
      capsuleSize: x.capsuleSize === 5 ? 5 : 3,
      capsuleAsked: x.capsuleAsked === true,
      misses: (Array.isArray(x.misses) ? x.misses.map(parseMiss).filter((m): m is Miss => !!m) : []).slice(-MISSES_KEPT),
      friends: parseFriends(x.friends),
      pilot: parsePilot(x.pilot),
      hapticOn: x.hapticOn !== false,
      backup: isObj(x.backup) && typeof x.backup.id === 'string' && x.backup.id ? { id: x.backup.id } : null,
      backupAsked: x.backupAsked === true,
      remind: x.remind === true,
      past: isObj(x.past) ? Object.fromEntries(Object.entries(x.past).flatMap(([k, v]) => { const r = isDateKey(k) ? parseResult(v) : null; return r ? [[k, r]] : [] })) : {},
      shields: Array.isArray(x.shields) ? [...new Set(x.shields.filter((d): d is string => typeof d === 'string' && isDateKey(d)))] : [],
    }
  } catch {
    return null
  }
}

/** Разобрать чужой текст сохранения (копию из облака) теми же правилами. */
export const readSave = (raw: string): SaveData | null => parse(raw)

const clone = (s: SaveData): SaveData => JSON.parse(JSON.stringify(s)) as SaveData // structuredClone нет на iOS до 15.4

export function loadSave(): SaveData {
  if (persist) {
    try {
      lastRaw = globalThis.localStorage.getItem(STORAGE_KEY)
      const parsed = parse(lastRaw)
      if (parsed) {
        memory = parsed
        return clone(parsed)
      }
      if (lastRaw) {
        // Не разобрали: прежде чем начать заново, откладываем то, что лежало, — поверх него уже запишется новое.
        broken = true
        globalThis.localStorage.setItem(`${STORAGE_KEY}.broken`, lastRaw)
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
    const raw = JSON.stringify(next)
    globalThis.localStorage.setItem(STORAGE_KEY, raw)
    lastRaw = raw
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
  lastRaw = null
}
