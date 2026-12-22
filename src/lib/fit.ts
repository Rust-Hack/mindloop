// «Подобрать уровень»: две короткие серии труднее обычного и рекомендация, с какого уровня начать. Чистые функции: проверяются Vitest.
// Подбор ничего не пишет: ни уровней, ни истории, ни зачёта. Рекомендацию принимает сам игрок, а проверяет первое обычное занятие (training.ts).
// Таблицы — план Mindloop 1.1, раздел 2.3. Все пороги — Допущение: проверить на живых людях.
import { exprOf } from './explain'
import { genCount, genFind } from './daily'
import { genNext } from './next'
import { forwardLength, genOrder, orderShowMs } from './order'
import { PALACE_WAIT_MS, palaceLength } from './palace'
import { genShift } from './shift'
import { L_MAX } from './ladder'
import { levelOf } from './training'
import type { TrainingData } from './trainTypes'

/** На одно задание — до двух минут, на пару — по минуте (у заданий с долгим показом больше, см. `fitLimit`). Лимит останавливает подбор, но ошибкой не считается. */
export const FIT_ONE_MS = 120_000
export const FIT_PAIR_MS = 60_000
export const FIT_WARN_MS = 10_000
export const FIT_MAX = 2

/** s — сохранённый уровень (или старт), f и c — границы предложения. */
export interface FitBase { id: string; s: number; f: number; c: number; fresh: boolean }
/** Новое задание — без уровня, без истории и без накопленных ответов: только ему можно предложить старт ниже обычного. */
export function fitBase(t: TrainingData, id: string): FitBase {
  const s = levelOf(t, id)
  const known = id in t.levels || (t.acc[id]?.t ?? 0) > 0 || t.blocks.some((b) => b.task === id)
  // «Что дальше»: с 14-го уровня правила те же, выше предлагать нечего. «Дворец»: с 19-го уже десять мест.
  return { id, s, f: known ? s : 1, c: id === 'next' ? 14 : id === 'palace' ? 19 : L_MAX, fresh: !known }
}
export const atTop = (b: FitBase): boolean => b.s >= b.c

const clamp = (b: FitBase, n: number): number => Math.min(b.c, Math.max(b.f, n))

/** Уровень первой серии. У «Дворца» проверяем следующую длину маршрута. */
export function firstLevel(b: FitBase): number {
  if (b.id === 'palace') return b.s <= 7 ? 8 : b.s <= 11 ? 12 : b.s <= 14 ? 15 : 19
  return Math.min(b.c, Math.max(8, b.s + 2))
}
/** Уровень второй серии по промахам в первой. */
export function secondLevel(b: FitBase, miss1: number): number {
  const a = firstLevel(b)
  if (b.id === 'order') return miss1 === 0 ? Math.min(b.c, a + 5) : miss1 === 1 ? a : Math.max(b.f, a - 4)
  return miss1 === 0 ? Math.min(b.c, a + 7) : miss1 === 1 ? a : Math.max(b.f, a - 4)
}

/** Рекомендация. `held` — у «Смены правил»: верно ли хоть раз сразу после смены в каждой серии (без этого выше не поднимаем). */
export function suggest(b: FitBase, miss1: number, miss2 = 0, held = true): number {
  if (atTop(b)) return b.s
  const a = firstLevel(b)
  if (b.id === 'palace') return clamp(b, b.s <= 7 ? (miss1 === 0 ? 8 : miss1 <= 2 ? 4 : 1) : miss1 === 0 ? a : b.s)
  const s2 = secondLevel(b, miss1)
  const row = b.id === 'order'
    ? (miss1 === 0 ? [s2, a, b.s] : miss1 === 1 ? [a, a - 3, b.s] : [s2, s2 - 1, s2 - 3])
    : (miss1 === 0 ? [s2, Math.min(s2, a + 3), a, b.s] : miss1 === 1 ? [a, a - 2, a - 4, b.s] : [s2, s2 - 1, s2 - 3, s2 - 3])
  const q = clamp(b, row[Math.min(miss2, row.length - 1)] as number)
  return !held && q > b.s ? b.s : q
}

/** Ответов в серии. */
export const seriesSize = (id: string, level: number): number => (id === 'shift' ? 8 : id === 'order' ? 2 : id === 'palace' ? palaceLength(level) : 4)
export const seriesOf = (id: string): number => (id === 'palace' ? 1 : 2)

/** Примеры серии одной строкой каждый: по ним видно повторы. У вспышек направление повторяться может. */
function keysOf(id: string, seed: string, level: number, n: number): string[] {
  if (id === 'count') return genCount(seed, level, n).problems.map(exprOf)
  if (id === 'find') return genFind(seed, level, n).rounds.map((r) => `${r.ask}|${r.cells.join()}`)
  if (id === 'next') return genNext(seed, level, n).items.map((x) => x.shown.join())
  if (id === 'order') return genOrder(seed, level, n).rounds.map((r) => `${r.reverse}|${r.seq.join()}`)
  return []
}
const good = (id: string, seed: string, level: number, n: number): boolean => {
  if (id === 'count') return genCount(seed, level, n).problems.some((p) => p.ops.includes('−'))
  if (id === 'shift') return genShift(seed, level, n).cards.some((c, i, all) => i > 0 && (all[i - 1] as typeof c).rule !== c.rule)
  return true
}
const TRIES = 20
export interface Series { seed: string; level: number; n: number; keys: string[] }
/** Собрать серию: свои исходные данные, без повторов внутри и с прошлой серией. Не вышло за 20 попыток — null, это не ошибка игрока. */
export function makeSeries(id: string, level: number, seed: string, used: string[] = [], tries = TRIES): Series | null {
  const n = seriesSize(id, level)
  for (let k = 0; k < tries; k++) {
    const s = `fit:${seed}:${id}:${k}`
    const keys = keysOf(id, s, level, n)
    if (good(id, s, level, n) && new Set(keys).size === keys.length && !keys.some((x) => used.includes(x))) return { seed: s, level, n, keys }
  }
  return null
}

/** Показ одного места в пробе «Дворца»: быстрее, чем в тренировке. */
export const palaceShow = (level: number): number => (palaceLength(level) <= 7 ? 4000 : 3000)
/** Предел времени на задание. У «Дворца» и «Порядка» почти всё время уходит на показ и ожидание, поэтому считаем его и добавляем время на ответы. */
export function fitLimit(b: FitBase, pair: boolean): number {
  const usual = pair ? FIT_PAIR_MS : FIT_ONE_MS
  const a = firstLevel(b)
  if (b.id === 'palace') { const n = palaceLength(a); return Math.max(usual, n * palaceShow(a) + PALACE_WAIT_MS + n * 8000) }
  if (b.id !== 'order') return usual
  const round = (L: number) => { const n = forwardLength(L); return 600 + n * (orderShowMs(L) + 250) + 1000 + 2000 + n * 1500 }
  return Math.max(usual, 2 * (round(a) + round(secondLevel(b, 0))))
}

/** «Смена правил»: верный ли хоть один ответ на первой карточке после смены. */
export function heldChange(s: Series, answers: boolean[]): boolean {
  const cards = genShift(s.seed, s.level, s.n).cards
  return cards.some((c, i) => i > 0 && (cards[i - 1] as typeof c).rule !== c.rule && answers[i] === true)
}

export interface FitRun { level: number; ok: number; n: number }
/** Итог подбора по заданию; q === null — серии не доиграны, уровня нет. */
export interface FitResult { base: FitBase; runs: FitRun[]; q: number | null }
export const changed = (r: FitResult): boolean => r.q !== null && r.q !== r.base.s

/** «На уровне 15 верно 4 из 4» или обе серии, если предлагаем уровень между ними: чужого результата не выдумываем. */
export function runsText(r: FitResult): string {
  const same = r.runs.filter((x) => x.level === r.q)
  const one = (x: FitRun) => `На уровне ${x.level} верно ${x.ok} из ${x.n}`
  if (same.length > 0) return `${one({ level: r.q as number, ok: same.reduce((s, x) => s + x.ok, 0), n: same.reduce((s, x) => s + x.n, 0) })}.`
  const [a, b] = r.runs
  if (a && b && a.level !== b.level) return `${one(a)}, на уровне ${b.level} — ${b.ok} из ${b.n}.`
  if (!a) return ''
  return `${one({ level: a.level, ok: r.runs.reduce((s, x) => s + x.ok, 0), n: r.runs.reduce((s, x) => s + x.n, 0) })}.`
}
