// «Смена правил»: карточка с цветной фигурой и два образца. Правило — «по цвету» или «по форме»: нажать образец,
// который совпадает с карточкой по этому признаку. Правило меняется каждые `interval` карточек.
// Уровни: смена раз в 10 карточек и 3 с на ответ (уровень 1) → раз в 4 и 1,5 с (10) → раз в 2–3 и 1 с (20).
import { COLORS, SHAPES, type Color, type Shape } from './glyphs'
import { atLevel, rngFor, shuffle } from './daily'

export type Rule = 'color' | 'shape'
export interface ShiftCard {
  rule: Rule
  card: string
  left: string
  right: string
  answer: 'left' | 'right'
}
export interface ShiftSet { seconds: number; interval: number; cards: ShiftCard[] }

export const shiftSeconds = (L: number): number => Math.round(atLevel(3, 1.5, 1, L) * 10) / 10
/** Не больше 6: иначе на низких уровнях в подходе из 10–20 карточек правило не успевает смениться. */
export const shiftInterval = (L: number): number => Math.min(6, Math.max(2, Math.round(atLevel(10, 4, 2, L))))

const glyph = (s: Shape, c: Color) => `${s}-${c}`

export function genShift(seed: string, L: number, n: number): ShiftSet {
  const r = rngFor(seed, 'shift')
  const interval = shiftInterval(L)
  const first = r() < 0.5 ? 0 : 1
  const cards: ShiftCard[] = []
  for (let i = 0; i < n; i++) {
    const rule: Rule = (first + Math.floor(i / interval)) % 2 === 0 ? 'color' : 'shape'
    const [s1, s2] = shuffle(SHAPES, r).slice(0, 2) as [Shape, Shape]
    const [c1, c2] = shuffle(COLORS, r).slice(0, 2) as [Color, Color]
    const a = glyph(s1, c1)
    const b = glyph(s2, c2)
    // карточка совпадает с одним образцом по форме, а с другим по цвету
    const sameShapeAsA = r() < 0.5
    const card = sameShapeAsA ? glyph(s1, c2) : glyph(s2, c1)
    const byShape = sameShapeAsA ? 'a' : 'b'
    const byColor = byShape === 'a' ? 'b' : 'a'
    const pick = rule === 'shape' ? byShape : byColor
    const swap = r() < 0.5
    const left = swap ? b : a
    const right = swap ? a : b
    const target = pick === 'a' ? a : b
    cards.push({ rule, card, left, right, answer: target === left ? 'left' : 'right' })
  }
  return { seconds: shiftSeconds(L), interval, cards }
}
