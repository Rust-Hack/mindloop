// «Повтори порядок»: клетки 3×3 загораются по одной; нужно нажать их в том же порядке, а на сложных уровнях — в обратном.
// Длина ряда: 3 в прямом порядке (уровень 1) → 6 (10) → 9 (20); в обратном на 2 короче (но не меньше 3).
import { atLevel, rngFor, shuffle } from './daily'

export interface OrderRound { seq: number[]; reverse: boolean; /** в каком порядке нажимать */ expect: number[] }
export interface OrderSet { showMs: number; rounds: OrderRound[] }

export const CELLS = 9
export const forwardLength = (L: number): number => Math.round(atLevel(3, 6, 9, L))
export const reverseLength = (L: number): number => Math.max(3, forwardLength(L) - 2)
/** С 5-го уровня каждый второй ряд — в обратном порядке. */
export const isReverse = (L: number, i: number): boolean => L >= 5 && i % 2 === 1
export const orderShowMs = (L: number): number => Math.round(atLevel(800, 650, 500, L))

export function genOrder(seed: string, L: number, n: number): OrderSet {
  const r = rngFor(seed, 'order')
  const rounds: OrderRound[] = []
  for (let i = 0; i < n; i++) {
    const reverse = isReverse(L, i)
    const len = reverse ? reverseLength(L) : forwardLength(L)
    const seq = shuffle(Array.from({ length: CELLS }, (_, k) => k), r).slice(0, len)
    rounds.push({ seq, reverse, expect: reverse ? [...seq].reverse() : seq })
  }
  return { showMs: orderShowMs(L), rounds }
}
