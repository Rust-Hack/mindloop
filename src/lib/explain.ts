// «Разобрать ошибку»: один приём для примера на счёт и похожие новые примеры. Чистые функции: проверяются Vitest.
import { genCount, type CountGen, type CountProblem } from './daily'
import { genNext, type NextItem } from './next'

export type Trick = 'net' | 'tens' | 'near' | 'cross' | 'split' | 'steps'
export const TRICK_TITLE: Record<Trick, string> = {
  net: 'Собери два действия в одно',
  tens: 'Найди круглое число',
  near: 'Округли, потом поправь',
  cross: 'Дойди до круглого десятка',
  split: 'Сначала десятки, потом единицы',
  steps: 'Считай по шагам',
}
export type Sum = Pick<CountProblem, 'terms' | 'ops' | 'answer'>
export interface Solved { trick: Trick; /** По шагам; каждое равенство верное. */ lines: string[]; /** Одной фразой для итога дня. */ short: string }

const sign = (n: number): string => (n < 0 ? `− ${-n}` : `+ ${n}`)
const tight = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`)
const write = (first: number, deltas: number[]): string => [String(first), ...deltas.map(sign)].join(' ')
export const exprOf = (p: Sum): string => write(p.terms[0] as number, deltasOf(p))
const deltasOf = (p: Sum): number[] => p.ops.map((o, i) => (o === '−' ? -1 : 1) * (p.terms[i + 1] as number))

/** Одно действие: чем оно трудно и как его разбить. */
function step(cur: number, d: number): { trick: Trick; parts: number[] } {
  const n = Math.abs(d), s = Math.sign(d), u = n % 10, c = cur % 10
  if (n >= 8 && u >= 8) return { trick: 'near', parts: [s * (n + 10 - u), -s * (10 - u)] }
  if (n < 10 && s > 0 && c > 0 && c + n > 10) return { trick: 'cross', parts: [10 - c, n - (10 - c)] }
  if (n < 10 && s < 0 && c > 0 && c < n) return { trick: 'cross', parts: [-c, -(n - c)] }
  if (n > 10 && u > 0) return { trick: 'split', parts: [s * (n - u), s * u] }
  return { trick: 'steps', parts: [d] }
}

/** Самый удобный способ: сначала смотрим, не упрощаются ли два действия вместе, потом разбиваем трудное действие. */
export function solveCount(p: Sum): Solved {
  const first = p.terms[0] as number
  const ds = deltasOf(p)
  // круглое число сразу: 19 + 21 − 30 — сначала 19 + 21 = 40 (а не 19 − 9)
  const zero = ds.some((a, i) => ds.some((b, j) => j > i && a + b === 0))
  const round = zero ? -1 : ds.findIndex((d) => d % 10 !== 0 && (first + d) % 10 === 0 && first + d > 0 && first + d <= 100) // за сотню уходить незачем: 42 − 21 + 68 − 61 проще как 42 − 21 + 7
  if (ds.length > 1 && round >= 0) {
    const order = [ds[round] as number, ...ds.filter((_, k) => k !== round)]
    const lines: string[] = []
    let cur = first
    for (const d of order) { lines.push(`${write(cur, [d])} = ${cur + d}`); cur += d }
    return { trick: 'tens', lines, short: `В ${exprOf(p)} сначала удобно посчитать ${lines[0]}` }
  }
  let best: { i: number; j: number; net: number; trick: 'net' | 'tens' } | null = null
  for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
    const a = ds[i] as number, b = ds[j] as number, net = a + b
    const trick = a * b < 0 && (Math.abs(net) <= 10 || net % 10 === 0) ? 'net' : a * b > 0 && net % 10 === 0 ? 'tens' : null
    if (trick && (!best || (trick === 'net' && best.trick === 'tens') || (trick === best.trick && Math.abs(net) < Math.abs(best.net)))) best = { i, j, net, trick }
  }
  if (best) {
    const { i, j, net, trick } = best
    const rest = ds.filter((_, k) => k !== i && k !== j)
    const left = write(first, net === 0 ? rest : [...rest, net])
    const together = `${tight(ds[i] as number)} и ${tight(ds[j] as number)} вместе — это ${net === 0 ? '0, их можно не считать' : tight(net)}.`
    return { trick, lines: [together, rest.length || net !== 0 ? `${left} = ${p.answer}` : `Остаётся ${p.answer}.`], short: `${exprOf(p)} проще решить как ${left}` }
  }
  const lines: string[] = []
  let trick: Trick = 'steps'
  let short = ''
  let cur = first
  for (const d of ds) {
    const st = step(cur, d)
    if (trick === 'steps' && st.trick !== 'steps') {
      trick = st.trick
      short = `${write(cur, [d])} проще решить как ${write(cur, st.parts)}`
    }
    for (const x of st.parts) { lines.push(`${write(cur, [x])} = ${cur + x}`); cur += x }
  }
  return { trick, lines, short: short || `${exprOf(p)}: сначала ${lines[0]}` }
}

/** Ошибка ровно в десятках: последняя цифра та же. */
export const onlyTens = (answer: number, picked: number): boolean => picked !== answer && (picked - answer) % 10 === 0

/** Новые примеры на тот же приём: столько же чисел и та же сложность. */
export function similarCount(p: Sum, level: number, seed: string, n = 3, gen: CountGen = 1): CountProblem[] {
  const { trick } = solveCount(p)
  const same: CountProblem[] = []
  const spare: CountProblem[] = []
  const used = new Set([exprOf(p)])
  for (let k = 0; k < 60 && same.length < n; k++) {
    for (const q of genCount(`${seed}:${k}`, level, 10, gen).problems) {
      const e = exprOf(q)
      if (used.has(e)) continue
      if (solveCount(q).trick === trick) { if (same.length < n) { same.push(q); used.add(e) } } else if (spare.length < n) spare.push(q)
    }
  }
  return [...same, ...spare].slice(0, n)
}

/** Вид ряда: числа с одним, двумя или тремя шагами; фигуры — меняется только форма или ещё и цвет. */
export const nextKind = (it: NextItem): string => (it.kind === 'num' ? `num${it.steps?.length ?? 0}` : `glyph${(it.colors?.length ?? 0) > 1 ? 2 : 1}`)
export function similarNext(it: NextItem, level: number, seed: string, n = 3): NextItem[] {
  const out: NextItem[] = []
  const used = new Set([it.shown.join()])
  for (let k = 0; k < 60 && out.length < n; k++) {
    for (const q of genNext(`${seed}:${k}`, level, 9).items) {
      if (out.length < n && nextKind(q) === nextKind(it) && !used.has(q.shown.join())) { out.push(q); used.add(q.shown.join()) }
    }
  }
  return out
}
