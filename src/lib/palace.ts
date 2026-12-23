// «Дворец» (метод «дворца памяти»): маршрут из мест, в каждое «кладёшь» предмет; через минуту вспоминаешь предметы по местам.
// Длина маршрута: 5 мест (уровень 1) → 7 (10) → 10 (20).
import { atLevel, rngFor, shuffle } from './daily'
import { WORDS } from './words'

/** Знакомый маршрут по дому и двору: порядок мест всегда один, меняются предметы. */
export const PLACES = ['дверь', 'прихожая', 'кухня', 'диван', 'окно', 'кровать', 'ванная', 'балкон', 'лестница', 'двор']

export interface PalaceQuestion { place: string; options: string[]; answer: string }
export interface PalaceSet { places: string[]; items: string[]; showMs: number; waitMs: number; questions: PalaceQuestion[] }

export const palaceLength = (L: number): number => Math.round(atLevel(5, 7, 10, L))
export const PALACE_SHOW_MS = 5000
export const PALACE_WAIT_MS = 60_000

export function genPalace(seed: string, L: number): PalaceSet {
  const r = rngFor(seed, 'palace')
  const n = palaceLength(L)
  const places = PLACES.slice(0, n)
  const pool = shuffle(WORDS.filter((w) => !PLACES.includes(w)), r) // «дверь» — место: предметом она запутает
  const items = pool.slice(0, n)
  const spare = pool.slice(n)
  const questions = places.map((place, i) => {
    const answer = items[i] as string
    // неверные варианты — другие предметы из маршрута (путаешь порядок) и лишние слова
    const wrong = shuffle([...items.filter((x) => x !== answer), ...spare.slice(0, 3)], r).slice(0, 3)
    return { place, answer, options: shuffle([answer, ...wrong], r) }
  })
  return { places, items, showMs: PALACE_SHOW_MS, waitMs: PALACE_WAIT_MS, questions }
}
