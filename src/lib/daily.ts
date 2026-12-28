// Набор дня без сервера: одна и та же дата даёт один и тот же набор у всех игроков.
// День считается по Минску (UTC+3 круглый год), а не по часам телефона.
// Параметры заданий — по таблице «Параметры по уровню» из описания; вызов дня идёт на фиксированном уровне CONFIG.level.
import { CONFIG } from '../config'
import { levelForDate } from './difficulty'
import { ALL_GLYPHS } from './glyphs'
import { WORDS } from './words'

const MINSK_OFFSET_MS = 3 * 60 * 60 * 1000

/** Дата по Минску в виде ГГГГ-ММ-ДД. */
export function minskDateKey(now: Date = new Date()): string {
  return new Date(now.getTime() + MINSK_OFFSET_MS).toISOString().slice(0, 10)
}

/** Строка в 32-битное число (FNV-1a). */
export function hashString(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Детерминированный генератор случайных чисел (mulberry32): числа от 0 до 1. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Зерно: дата ГГГГММДД + название набора. */
export const rngFor = (date: string, salt: string) => mulberry32(hashString(`mindloop:${salt}:${date.replace(/-/g, '')}`))

type Rng = () => number
const int = (r: Rng, n: number) => Math.floor(r() * n)

export function shuffle<T>(arr: readonly T[], r: Rng): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(r, i + 1)
    ;[a[i], a[j]] = [a[j] as T, a[i] as T]
  }
  return a
}

/** Значение параметра на уровне L по трём опорным точкам (уровни 1, 10, 20), линейно между ними. */
export function atLevel(v1: number, v10: number, v20: number, L: number): number {
  return L <= 10 ? v1 + ((v10 - v1) * (L - 1)) / 9 : v10 + ((v20 - v10) * (L - 10)) / 10
}

// ---------- «Найди на месте» ----------
export interface FindRound {
  /** Значки по клеткам: индекс клетки → значок или null. */
  cells: (string | null)[]
  /** Какой значок спрашиваем и в какой клетке он стоял. */
  ask: string
  answer: number
}
export interface FindSet { grid: number; showMs: number; rounds: FindRound[] }

/** Плавное начало вызова дня: первые раунды легче, последние труднее, всего значков за задание столько же (5·6 = 3+4+5+6+6+6).
 *  Поэтому сравнение с прошлым днём той же сложности остаётся честным. Тренировка идёт на своём уровне без разгона. */
const WARM = [-2, -1, 0, 1, 1, 1]
/** С этой даты. Прежние дни можно пройти ещё раз, и они должны остаться такими, какими были. */
export const WARM_FROM = '2026-12-29'
export const warmStart = (date: string): boolean => date >= WARM_FROM

export function genFind(date: string, L: number = levelForDate(date), n: number = CONFIG.rounds.find, warm = false): FindSet {
  const r = rngFor(date, 'find')
  const count = Math.round(atLevel(3, 6, 10, L))
  const grid = Math.round(atLevel(3, 4, 5, L))
  const showMs = Math.round(atLevel(4000, 2500, 1500, L))
  const rounds: FindRound[] = []
  for (let k = 0; k < n; k++) {
    const c = count + (warm ? WARM[k] ?? 0 : 0)
    const glyphs = shuffle(ALL_GLYPHS, r).slice(0, c)
    const spots = shuffle(Array.from({ length: grid * grid }, (_, i) => i), r).slice(0, c)
    const cells: (string | null)[] = Array(grid * grid).fill(null)
    glyphs.forEach((g, i) => (cells[spots[i] as number] = g))
    const q = int(r, c)
    rounds.push({ cells, ask: glyphs[q] as string, answer: spots[q] as number })
  }
  return { grid, showMs, rounds }
}

// ---------- «Где мигнуло» ----------
export type BlinkSign = 'plus' | 'cross'
/** За один взгляд: знак в центре и кольцо с прорезью сверху (`dir`) среди колец с другой прорезью (`gap`: 1 — вправо, 2 — вниз, 3 — влево). */
export interface BlinkRound { sign: BlinkSign; dir: number; others: { dir: number; gap: number }[] }
export interface BlinkSet { dirs: number; flashMs: number; rounds: BlinkRound[] }

/** Правила: 1 — только место вспышки (до версии 1.5), 2 — знак и место. Результаты и уровни разных правил не сравниваем. */
export const BLINK_GEN = 2
/** Штриховка после вспышки: без неё помогал бы след в глазу. */
export const BLINK_MASK_MS = 100

/** Длина вспышки и число колец — Допущение. 23.12.2026 вспышка длиннее на треть с лишним (было 600/300/150): «кольца быстро исчезают». */
export function genBlink(date: string, L: number = levelForDate(date), rn: number = CONFIG.rounds.blink): BlinkSet {
  const r = rngFor(date, 'blink')
  const dirs = Math.round(atLevel(3, 8, 8, L))
  const flashMs = Math.round(atLevel(800, 420, 220, L))
  const nd = Math.min(dirs - 1, Math.round(atLevel(1, 3, 6, L)))
  const rounds: BlinkRound[] = []
  for (let k = 0; k < rn; k++) {
    const dir = int(r, dirs)
    const others = shuffle(Array.from({ length: dirs }, (_, i) => i).filter((i) => i !== dir), r).slice(0, nd).map((d) => ({ dir: d, gap: 1 + int(r, 3) }))
    rounds.push({ sign: r() < 0.5 ? 'plus' : 'cross', dir, others })
  }
  return { dirs, flashMs, rounds }
}

// ---------- запасной раунд ----------
/** Раунд, который уже показали, а игрок вышел до ответа: `at` — его номер, `k` — который раз вернулись. */
export interface Swap { at: number; k: number }
/** Вместо увиденного раунда — другой той же сложности: выйти и посмотреть ещё раз не получится. Остальные раунды дня прежние. */
export function withSwap<T>(rounds: T[], swap: Swap | undefined, make: (seed: string) => T[], seed: string): T[] {
  const other = swap ? make(`${seed}~${swap.k}`)[swap.at] : undefined
  return swap && other ? rounds.map((r, i) => (i === swap.at ? other : r)) : rounds
}

// ---------- «Счёт на лету» ----------
export interface CountProblem {
  terms: number[]
  /** Действия между числами: ops[i] стоит перед terms[i + 1]. */
  ops: ('+' | '−')[]
  options: number[]
  answer: number
}
export interface CountSet { seconds: number; problems: CountProblem[] }

/** Какие неверные варианты: 1 — рядом с верным (вызов дня), 2 — на уровнях от 6 ещё и с той же последней цифрой (тренировка). */
export type CountGen = 1 | 2
export const COUNT_GEN: CountGen = 2

/** Два соседних десятка и две цифры: у каждой последней цифры по два ответа, поэтому одной её мало. */
export function tensOptions(answer: number, r: Rng): number[] {
  const t = Math.floor(answer / 10), u = answer % 10
  const t2 = t === 0 ? 1 : r() < 0.5 ? t - 1 : t + 1
  const near = Array.from({ length: 10 }, (_, d) => d).filter((d) => d !== u && Math.abs(d - u) <= 3)
  const u2 = near[int(r, near.length)] as number
  return shuffle([t, t2].flatMap((x) => [x * 10 + u, x * 10 + u2]), r)
}

const sameProblem = (a: CountProblem, b: CountProblem | undefined): boolean => !!b && a.terms.join() === b.terms.join() && a.ops.join() === b.ops.join()
export function genCount(date: string, L: number = levelForDate(date), rn: number = CONFIG.rounds.count, gen: CountGen = 1): CountSet {
  const r = rngFor(date, 'count')
  const ro = rngFor(date, 'count-options') // своя последовательность: сами примеры от вида вариантов не меняются
  const rk = rngFor(date, 'count-rank')
  const n = Math.round(atLevel(2, 3, 4, L))
  const max = Math.round(atLevel(20, 50, 100, L))
  const seconds = Math.round(atLevel(8, 5, 4, L))
  // С уровня 6 неверные варианты стоят рядом с верным (±1…3), ниже — ещё и далёкие (±10).
  const nearSteps = L >= 6 ? [1, -1, 2, -2, 3, -3] : [1, -1, 2, -2, 10, -10]
  const problems: CountProblem[] = []
  for (let k = 0; k < rn; k++) {
    const terms = [2 + int(r, max - 1)]
    const ops: ('+' | '−')[] = []
    let acc = terms[0] as number
    for (let i = 1; i < n; i++) {
      const minus = r() < 0.5 && acc > 2
      let b = minus ? 2 + int(r, Math.min(max, acc) - 1) : 2 + int(r, max - 1)
      // 27 − 27 + 40 считать нечего: сдвигаем число, которое гасит соседнее
      const wasMinus = i > 1 && ops[i - 2] === '−'
      if (b === terms[i - 1] && minus !== wasMinus) b += b > 2 ? -1 : minus && acc < 4 ? 0 : 1
      ops.push(minus ? '−' : '+')
      terms.push(b)
      acc = minus ? acc - b : acc + b
    }
    // Сколько неверных меньше верного — от 0 до 3 поровну: иначе верный почти всегда один из двух средних и его можно угадать без счёта.
    const steps = shuffle(nearSteps, r)
    const low = steps.filter((d) => d < 0 && acc + d >= 0).slice(0, int(rk, 4))
    const opts = [acc, ...[...low, ...steps.filter((d) => d > 0)].slice(0, 3).map((d) => acc + d)]
    const options = shuffle(opts, r)
    problems.push({ terms, ops, answer: acc, options: gen === 2 && L >= 6 ? tensOptions(acc, ro) : options })
  }
  // Тренировка: тот же пример два раза подряд выглядит как сбой — берём другой. Вызов дня (gen 1) не трогаем: он одинаковый у всех.
  if (gen === 2) problems.forEach((p, k) => {
    const near = [problems[k - 1], problems[k + 1]]
    if (sameProblem(p, near[0])) problems[k] = genCount(`${date}·${k}`, L, rn, gen).problems.find((x) => !near.some((y) => sameProblem(x, y))) ?? p
  })
  return { seconds, problems }
}

// ---------- «Вчерашнее» ----------
export interface Pair { word: string; glyph: string }

/** Пары дня выводятся только из даты: «вчерашние» пары берём от вчерашней даты, хранить их не нужно. */
export function pairsFor(date: string): Pair[] {
  const r = rngFor(date, 'pairs')
  const words = shuffle(WORDS, r).slice(0, CONFIG.pairs)
  const glyphs = shuffle(ALL_GLYPHS, r).slice(0, CONFIG.pairs)
  return words.map((word, i) => ({ word, glyph: glyphs[i] as string }))
}

/** Вопрос по паре с номером i: слово и 6 значков на выбор. */
export function pairQuestion(date: string, i: number): { word: string; options: string[]; answer: string } {
  const pair = pairsFor(date)[i] as Pair
  const r = rngFor(date, `pairq${i}`)
  const others = shuffle(ALL_GLYPHS.filter((g) => g !== pair.glyph), r).slice(0, CONFIG.options - 1)
  return { word: pair.word, options: shuffle([pair.glyph, ...others], r), answer: pair.glyph }
}
