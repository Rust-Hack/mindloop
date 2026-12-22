// «Что дальше»: ряд чисел или фигур с пропуском в конце; нужно выбрать следующий. Всё нажатием.
// Уровни: +n и −n (1–6) → чередование двух правил (7–13) → три правила / два признака у фигур (14–20).
import { COLORS, SHAPES, colorName, glyphName, shapeName, type Color, type Shape } from './glyphs'
import { rngFor, shuffle } from './daily'

export interface NextItem {
  kind: 'num' | 'glyph'
  /** Показанные члены ряда (числа строками или id значков). */
  shown: string[]
  options: string[]
  answer: string
  /** Правило: шаги чисел по кругу или круги формы и цвета. Из него собирается объяснение. */
  steps?: number[]
  shapes?: string[]
  colors?: string[]
}

const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`)

/** Объяснение ряда простыми словами: какое правило и почему ответ такой. */
export function explainNext(it: NextItem): string[] {
  const last = it.shown[it.shown.length - 1] as string
  if (it.steps?.length) {
    const st = it.steps
    const rule = st.length === 1 ? `Каждый раз ${signed(st[0] as number)}.`
      : st.length === 2 ? `Чередуются ${signed(st[0] as number)} и ${signed(st[1] as number)}.`
      : `По кругу идут ${st.slice(0, -1).map(signed).join(', ')} и ${signed(st[st.length - 1] as number)}.`
    const d = st[(it.shown.length - 1) % st.length] as number
    return [rule, `После ${last} шаг ${signed(d)}: получается ${it.answer}.`]
  }
  const out = [`Форма по кругу: ${(it.shapes ?? []).map((x) => shapeName(x as Shape)).join(', ')}.`]
  out.push(it.colors && it.colors.length > 1 ? `Цвет по своему кругу: ${it.colors.map((x) => colorName(x as Color)).join(', ')}.` : 'Цвет не меняется.')
  out.push(`Дальше — ${glyphName(it.answer)}.`)
  return out
}
export interface NextSet { items: NextItem[] }

type Rng = () => number
const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1))

/** Шаги по уровню: один шаг (+n или −n), два чередующихся или три по кругу. */
export function stepsFor(L: number, r: Rng): number[] {
  if (L <= 6) {
    const d = int(r, 2, Math.min(9, 2 + L)) * (r() < 0.5 ? 1 : -1)
    return [d]
  }
  if (L <= 13) {
    const a = int(r, 2, 6 + (L - 7))
    let b = int(r, 2, 6 + (L - 7))
    if (b === a) b += 1
    return r() < 0.5 ? [a, -b] : [a, b]
  }
  const a = int(r, 2, 9)
  const b = int(r, 2, 9)
  const c = int(r, 2, 9)
  return r() < 0.5 ? [a, -b, c] : [a, b, -c]
}

export const shownCount = (L: number): number => Math.round(L <= 6 ? 4 + (L - 1) / 5 : L <= 13 ? 5 + (L - 7) / 6 : 6)

function numItem(L: number, r: Rng): NextItem {
  const steps = stepsFor(L, r)
  const shown = shownCount(L)
  const seq: number[] = []
  // стартуем так, чтобы ряд не ушёл в минус
  let cur = 0
  let min = 0
  const all: number[] = [0]
  for (let i = 0; i < shown; i++) { cur += steps[i % steps.length] as number; all.push(cur); min = Math.min(min, cur) }
  const v = int(r, 4, 30) - min
  for (let i = 0; i <= shown; i++) seq.push(v + (all[i] as number))
  const answer = seq[shown] as number
  const last = seq[shown - 1] as number
  const prevStep = steps[(shown - 2) % steps.length] as number // шаг, который игрок видел последним
  const trap = last + prevStep // «то же правило, что на прошлом шаге»
  const cand = [answer + 1, answer - 1, answer + 2, answer - 2, trap, answer + 3, answer - 3]
  const opts = new Set<number>([answer])
  for (const c of [trap, ...shuffle(cand, r)]) if (opts.size < 4 && c >= 0 && c !== answer) opts.add(c)
  return {
    kind: 'num', shown: seq.slice(0, shown).map(String), options: shuffle([...opts], r).map(String), answer: String(answer), steps,
  }
}

/** Фигуры: форма идёт по кругу из 2–3, на высоких уровнях цвет — по своему кругу. */
function glyphItem(L: number, r: Rng): NextItem {
  const shapes = shuffle(SHAPES, r).slice(0, int(r, 2, 3))
  const colors = shuffle(COLORS, r).slice(0, 2 + (r() < 0.5 ? 1 : 0))
  const both = L >= 14
  const shown = L >= 14 ? 6 : 5
  const at = (i: number) => `${shapes[i % shapes.length]}-${both ? colors[i % colors.length] : colors[0]}`
  const seq = Array.from({ length: shown + 1 }, (_, i) => at(i))
  const answer = seq[shown] as string
  const [s, c] = answer.split('-') as [string, string]
  const other = (list: readonly string[], x: string) => list.find((y) => y !== x) as string
  const sOther = other(shapes.length > 1 ? shapes : SHAPES, s)
  const cOther = other(both ? colors : COLORS, c)
  const cand = [`${s}-${cOther}`, `${sOther}-${c}`, `${sOther}-${cOther}`, `${(shapes[(shown + 1) % shapes.length] as string)}-${c}`]
  const opts = new Set<string>([answer])
  for (const x of cand) if (opts.size < 4 && x !== answer) opts.add(x)
  for (const x of shuffle(SHAPES.flatMap((a) => COLORS.map((b) => `${a}-${b}`)), r)) if (opts.size < 4 && x !== answer) opts.add(x)
  return { kind: 'glyph', shown: seq.slice(0, shown), options: shuffle([...opts], r), answer, shapes: [...shapes], colors: both ? [...colors] : [colors[0] as string] }
}

export function genNext(seed: string, L: number, n: number): NextSet {
  const r = rngFor(seed, 'next')
  const items: NextItem[] = []
  for (let i = 0; i < n; i++) items.push(L >= 8 && i % 3 === 2 ? glyphItem(L, r) : numItem(L, r))
  return { items }
}
