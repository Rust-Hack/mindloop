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

interface Step { /** Чем действие трудно; null — считается сразу. */ trick: Trick | null; parts: number[]; /** Во сколько лёгких действий оно обходится. */ cost: number }
/** Одно действие: считается ли сразу, а если нет — как его разбить. */
function step(cur: number, d: number): Step {
  const n = Math.abs(d), s = Math.sign(d), u = n % 10, c = cur % 10
  if (cur + d === 0) return { trick: null, parts: [d], cost: 0.5 }
  if (u === 0 || (cur + d) % 10 === 0) return { trick: null, parts: [d], cost: 1 }
  if (s > 0 ? c + u < 10 : c >= u) return { trick: null, parts: [d], cost: n < 10 || cur < 10 || c === 0 ? 1 : 1.5 } // без перехода через десяток
  if (u >= 8) return { trick: 'near', parts: [s * (n + 10 - u), -s * (10 - u)], cost: 2 }
  if (n < 10) return c === 0 ? { trick: null, parts: [d], cost: 1.5 } : { trick: 'cross', parts: s > 0 ? [10 - c, n - (10 - c)] : [-c, -(n - c)], cost: 2 }
  return { trick: 'split', parts: [s * (n - u), s * u], cost: 3 }
}
/** Единственное действие двузначным числом показываем по частям: иначе разбор просто повторит ответ. */
function only(cur: number, d: number): Step {
  const n = Math.abs(d), s = Math.sign(d), u = n % 10, st = step(cur, d)
  if (st.trick || n < 10 || u === 0 || cur + d === 0) return st
  return { trick: 'split', parts: [s * (n - u), s * u], cost: 3 }
}

interface Way extends Solved { cost: number; /** Самое большое число по пути. */ top: number }

/** Посчитать подряд в этом порядке. null — по пути вышло меньше нуля. */
function inOrder(p: Sum, order: number[], direct: boolean): Way | null {
  const lines: string[] = []
  const expr = exprOf(p)
  let cur = p.terms[0] as number, cost = direct ? 0 : 0.75, top = cur // менять порядок — только если это заметно короче
  let trick: Trick | null = null, short = ''
  for (const [k, d] of order.entries()) {
    if (cur + d < 0) return null
    const st = order.length === 1 ? only(cur, d) : step(cur, d)
    const line = `${write(cur, [d])} = ${cur + d}`
    const round = !st.trick && d % 10 !== 0 && cur + d > 0 && (cur + d) % 10 === 0
    if (!trick && st.trick) { trick = st.trick; short = `${k > 0 ? `В ${expr}: ` : ''}${write(cur, [d])} проще решить как ${write(cur, st.parts)}` }
    if (!trick && round) { trick = 'tens'; short = k === 0 ? `В ${expr} сначала удобно посчитать ${line}` : `В ${expr} по пути выходит круглое число: ${line}` }
    cost += st.cost
    for (const x of st.parts) { lines.push(`${write(cur, [x])} = ${cur + x}`); cur += x; top = Math.max(top, cur) }
  }
  if (order.length === 1 && cur === 0) return { trick: 'steps', lines: ['Вычитаем столько же, сколько было.', ...lines], short: `${lines[0]}: вычитаем столько же, сколько было`, cost, top }
  if (order.length === 1 && lines.length === 1) short = lines[0] as string
  if (!direct && trick !== 'tens') short = `В ${expr} сначала удобно посчитать ${write(p.terms[0] as number, [order[0] as number])} = ${(p.terms[0] as number) + (order[0] as number)}`
  return { trick: trick ?? 'steps', lines, short: short || `${expr} можно посчитать по порядку: сначала ${lines.join(', потом ')}`, cost, top }
}

/** Сначала собрать два действия в одно, потом посчитать остальное в этом порядке. */
function together(p: Sum, a: number, b: number, rest: number[]): Way | null {
  const net = a + b
  const trick: Trick | null = a * b < 0 && (Math.abs(net) <= 10 || net % 10 === 0) ? 'net' : a * b > 0 && net % 10 === 0 ? 'tens' : null
  if (!trick) return null
  const head = `${tight(a)} и ${tight(b)} вместе — это ${net === 0 ? '0, их можно не считать' : tight(net)}.`
  const left = write(p.terms[0] as number, rest)
  const join = net === 0 ? 0.25 : trick === 'tens' ? 1 : step(Math.max(Math.abs(a), Math.abs(b)), -Math.min(Math.abs(a), Math.abs(b))).cost + (net < 0 ? 0.5 : 0)
  const short = `${exprOf(p)} проще решить как ${left}`
  if (!rest.length) return { trick, lines: [head, `Остаётся ${p.answer}.`], short, cost: join, top: p.terms[0] as number }
  const way = inOrder(p, rest, true)
  if (!way) return null
  // всё считается сразу — одной строкой, иначе показываем и трудное действие
  const easy = way.lines.length === rest.length
  return { trick, lines: [head, ...(easy ? [`${left} = ${p.answer}`] : way.lines)], short, cost: join + way.cost, top: way.top }
}

const orders = (list: number[]): number[][] => (list.length < 2 ? [list] : list.flatMap((x, i) => orders(list.filter((_, k) => k !== i)).map((o) => [x, ...o])))

/** Самый короткий путь без чисел меньше нуля. Прямой счёт — первый: при равенстве остаётся он. За сотню выходим, только если иначе никак. */
export function solveCount(p: Sum): Solved {
  const ds = deltasOf(p)
  const ways: Way[] = [inOrder(p, ds, true) as Way] // в самих примерах прямой счёт никогда не уходит ниже нуля
  for (const o of orders(ds)) { const w = inOrder(p, o, false); if (w) ways.push(w) }
  for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
    const a = ds[i] as number, b = ds[j] as number
    const rest = ds.filter((_, k) => k !== i && k !== j)
    for (const o of orders(a + b === 0 ? rest : [...rest, a + b])) { const w = together(p, a, b, o); if (w) ways.push(w) }
  }
  const near = ways.filter((w) => w.top <= 100)
  const { trick, lines, short } = (near.length ? near : ways).reduce((x, w) => (w.cost < x.cost ? w : x))
  return { trick, lines, short }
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
