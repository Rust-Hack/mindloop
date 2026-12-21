// Контрольный замер: три задания, которых нет в тренировках. Условия всегда одни и те же, подстройки нет.
// Меняются только наборы (значки и числа) и порядок, тип заданий тот же. Чистая логика: проверяется Vitest.
import { COLORS, SHAPES, glyphName } from './glyphs'
import { rngFor, shuffle } from './daily'
import type { BackResult, ProbeId, ProbeRecord, RuleResult, StopResult } from './trainTypes'

export const PROBE_PLAN: ProbeId[] = ['stop', 'rulefind', 'back']

// ---------- «Стоп-сигнал» ----------
/** Пары значков по номеру замера: «зелёный — жми, красный — не жми». Форма и узор разные, не только цвет. */
export const STOP_PAIRS = [
  { go: 'circle-green', stop: 'square-red' },
  { go: 'star-green', stop: 'diamond-red' },
  { go: 'hexagon-green', stop: 'triangle-red' },
]
export const STOP_COUNT = 70
export const STOP_SHOW_MS = 900
export const STOP_GAP_MS = 600
export const STOP_GO_SHARE = 0.7

/** Подпись к паре: «Зелёная звезда — жми, красный ромб — нет». Берётся из самой пары, а не пишется отдельно. */
export function stopPrompt(p: { go: string; stop: string }): string {
  const go = glyphName(p.go)
  return `${go.charAt(0).toUpperCase()}${go.slice(1)} — жми, ${glyphName(p.stop)} — нет`
}

export interface StopSet { pair: { go: string; stop: string }; seq: boolean[] }
/** true — «зелёный, жми». Три одинаковых подряд бывает, четыре — нет. */
export function genStop(index: number, n: number = STOP_COUNT): StopSet {
  const r = rngFor(`probe${index}`, 'stop')
  const goN = Math.round(n * STOP_GO_SHARE)
  const base = shuffle([...Array(goN).fill(true), ...Array(n - goN).fill(false)] as boolean[], r)
  for (let i = 3; i < base.length; i++) {
    if (base[i] === base[i - 1] && base[i] === base[i - 2] && base[i] === base[i - 3]) {
      const j = base.findIndex((v, k) => k > i && v !== base[i])
      if (j > 0) [base[i], base[j]] = [base[j] as boolean, base[i] as boolean]
    }
  }
  return { pair: STOP_PAIRS[index % STOP_PAIRS.length] as StopSet['pair'], seq: base }
}

export interface StopEvent { go: boolean; tapped: boolean; rt?: number }
export function scoreStop(events: StopEvent[]): StopResult {
  let hits = 0, misses = 0, falseAlarms = 0, correctStops = 0
  const rts: number[] = []
  for (const e of events) {
    if (e.go) { if (e.tapped) { hits++; if (e.rt !== undefined) rts.push(e.rt) } else misses++ } else if (e.tapped) falseAlarms++
    else correctStops++
  }
  const total = events.length
  return {
    acc: total ? Math.round(((hits + correctStops) / total) * 100) : 0,
    rt: rts.length ? Math.round(rts.reduce((a, b) => a + b, 0) / rts.length) : 0,
    hits, misses, falseAlarms, total,
  }
}

// ---------- «Найди по правилу» ----------
/** Что искать, по номеру замера (в первый раз — красные круги). */
export const RULE_TARGETS = ['circle-red', 'triangle-blue', 'star-green', 'square-orange', 'diamond-purple']
export const RULE_BOARDS = 5
export const RULE_CELLS = 24
export interface RuleBoard { cells: string[]; targets: number[] }
export interface RuleSet { target: string; boards: RuleBoard[] }

export function genRule(index: number, boards: number = RULE_BOARDS): RuleSet {
  const target = RULE_TARGETS[index % RULE_TARGETS.length] as string
  const r = rngFor(`probe${index}`, 'rule')
  const others = SHAPES.flatMap((s) => COLORS.map((c) => `${s}-${c}`)).filter((g) => g !== target)
  const out: RuleBoard[] = []
  for (let b = 0; b < boards; b++) {
    const k = 4 + Math.floor(r() * 3) // 4–6 нужных значков
    const spots = new Set(shuffle(Array.from({ length: RULE_CELLS }, (_, i) => i), r).slice(0, k))
    const cells = Array.from({ length: RULE_CELLS }, (_, i) => (spots.has(i) ? target : (others[Math.floor(r() * others.length)] as string)))
    out.push({ cells, targets: [...spots].sort((a, b2) => a - b2) })
  }
  return { target, boards: out }
}

export interface RuleBoardOutcome { hits: number; falsePicks: number; missed: number; targets: number; ms: number }
export function scoreBoard(board: RuleBoard, picked: number[], ms: number): RuleBoardOutcome {
  const set = new Set(board.targets)
  const hits = picked.filter((i) => set.has(i)).length
  return { hits, falsePicks: picked.length - hits, missed: board.targets.length - hits, targets: board.targets.length, ms }
}
export function scoreRule(outs: RuleBoardOutcome[]): RuleResult {
  const targets = outs.reduce((s, o) => s + o.targets, 0)
  const hits = outs.reduce((s, o) => s + o.hits, 0)
  const falsePicks = outs.reduce((s, o) => s + o.falsePicks, 0)
  const missed = outs.reduce((s, o) => s + o.missed, 0)
  const ms = outs.reduce((s, o) => s + o.ms, 0)
  return {
    acc: targets ? Math.max(0, Math.round(((hits - falsePicks) / targets) * 100)) : 0,
    secs: outs.length ? Math.round(ms / outs.length / 100) / 10 : 0,
    hits, falsePicks, missed, targets, boards: outs.length,
  }
}

// ---------- «Числа назад» ----------
export const BACK_START = 3
export const BACK_MAX_ERRORS = 2
export const BACK_SHOW_MS = 800
/** Ряд цифр длины len для попытки k замера index (без двух одинаковых подряд). */
export function genBackSeq(index: number, k: number, len: number): number[] {
  const r = rngFor(`probe${index}`, `back${k}`)
  const seq: number[] = []
  while (seq.length < len) {
    const d = Math.floor(r() * 10)
    if (d !== seq[seq.length - 1]) seq.push(d)
  }
  return seq
}
export interface BackState { len: number; errors: number; best: number; tries: number; over: boolean }
export const backStart = (): BackState => ({ len: BACK_START, errors: 0, best: 0, tries: 0, over: false })
/** Ряд верный — длина растёт; ошибся дважды (всего) — конец. Лучшая длина — результат. */
export function backStep(s: BackState, ok: boolean): BackState {
  const errors = s.errors + (ok ? 0 : 1)
  return { len: ok ? s.len + 1 : s.len, errors, best: ok ? Math.max(s.best, s.len) : s.best, tries: s.tries + 1, over: errors >= BACK_MAX_ERRORS || s.len > 12 }
}
export const backResult = (s: BackState): BackResult => ({ span: s.best, tries: s.tries })

// ---------- Сравнение с прошлым замером ----------
/** `mixed` — скорость и точность разошлись: быстрее, но с ошибками (или наоборот). */
export type Change = 'up' | 'same' | 'down' | 'mixed'
export interface ProbeLine { task: ProbeId; prev: number; cur: number; change: Change; text: string }

const primary = (p: ProbeRecord, t: ProbeId): number | undefined => (t === 'stop' ? p.stop?.acc : t === 'rulefind' ? p.rulefind?.acc : p.back?.span)

type Dir = 'up' | 'same' | 'down'
const dir = (delta: number, step: number): Dir => (delta >= step ? 'up' : delta <= -step ? 'down' : 'same')
/** Быстрее — лучше: время стало меньше хотя бы на долю `part`. */
const speedDir = (prev: number, cur: number, part: number): Dir => (prev <= 0 || cur <= 0 ? 'same' : cur <= prev * (1 - part) ? 'up' : cur >= prev * (1 + part) ? 'down' : 'same')
const both = (acc: Dir, fast: Dir): Change => (acc === fast || fast === 'same' ? acc : acc === 'same' ? fast : 'mixed')

/** Точность и скорость задания по отдельности; у «Чисел назад» скорости нет. */
function partsFor(task: ProbeId, prev: ProbeRecord, cur: ProbeRecord): { acc: Dir; fast: Dir } | null {
  if (task === 'back') return prev.back && cur.back ? { acc: dir(cur.back.span - prev.back.span, 1), fast: 'same' } : null
  if (task === 'stop') return prev.stop && cur.stop ? { acc: dir(cur.stop.acc - prev.stop.acc, 3), fast: speedDir(prev.stop.rt, cur.stop.rt, 0.05) } : null
  return prev.rulefind && cur.rulefind ? { acc: dir(cur.rulefind.acc - prev.rulefind.acc, 5), fast: speedDir(prev.rulefind.secs, cur.rulefind.secs, 0.1) } : null
}

export function changeFor(task: ProbeId, prev: ProbeRecord, cur: ProbeRecord): Change {
  const p = partsFor(task, prev, cur)
  return p ? both(p.acc, p.fast) : 'same'
}

const ACC: Record<Dir, string> = { up: 'точность выше', same: 'точность та же', down: 'точность ниже' }
const FAST: Record<Dir, string> = { up: 'быстрее', same: 'скорость та же', down: 'медленнее' }

export const primaryOf = primary
export function lines(prev: ProbeRecord, cur: ProbeRecord): ProbeLine[] {
  return PROBE_PLAN.flatMap((task) => {
    const a = primary(prev, task)
    const b = primary(cur, task)
    if (a === undefined || b === undefined) return []
    const change = changeFor(task, prev, cur)
    const p = partsFor(task, prev, cur)
    const text = change === 'same' || !p ? 'без изменений'
      : task === 'back' ? (change === 'up' ? 'ряд длиннее, чем в прошлый раз' : 'ряд короче, чем в прошлый раз')
      : `${ACC[p.acc]}, ${FAST[p.fast]}`
    return [{ task, prev: a, cur: b, change, text }]
  })
}

const COUNT = ['', 'один', 'два', 'три']
/** Итог сравнения: сколько показателей выше, ниже, без изменений и где скорость разошлась с точностью. Ничего не прячем. */
export function headline(ls: ProbeLine[]): string {
  if (ls.length === 0) return 'Это первая точка. С ней будем сравнивать через 4 недели.'
  const n = (c: Change) => ls.filter((l) => l.change === c).length
  if (n('same') === ls.length) return 'Пока без изменений'
  if (n('up') === ls.length) return ls.length === 1 ? 'Показатель выше' : 'Все показатели выше'
  if (n('down') === ls.length) return ls.length === 1 ? 'Показатель ниже' : 'Все показатели ниже'
  const parts = ([['up', 'выше'], ['down', 'ниже'], ['same', 'без изменений'], ['mixed', '— скорость и точность разошлись']] as const)
    .filter(([c]) => n(c) > 0)
    .map(([c, t], i) => `${COUNT[n(c)] ?? n(c)}${i === 0 ? (n(c) === 1 ? ' показатель' : ' показателя') : ''} ${t}`)
  const line = parts.join(', ')
  return line.charAt(0).toUpperCase() + line.slice(1)
}

export const PROBE_NOTE = 'Контрольный замер: задания, которых нет в тренировках. Это не диагноз и не лечение.'
