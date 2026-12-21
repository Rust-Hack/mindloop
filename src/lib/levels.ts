// Что значит уровень на деле: сколько чисел, направлений, секунд. Числа берём из самих генераторов, чтобы подпись не разошлась с заданием.
import { atLevel, genBlink, genCount, genFind } from './daily'
import { forwardLength, reverseLength } from './order'
import { palaceLength } from './palace'
import { shiftInterval, shiftSeconds } from './shift'
import { plural } from './dates'

const NUM = ['ноль', 'одно', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять']
const word = (n: number): string => NUM[n] ?? String(n)
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
const ru = (n: number): string => String(n).replace('.', ',')
const secs = (n: number): string => `${ru(n)} ${Number.isInteger(n) ? plural(n, 'секунда', 'секунды', 'секунд') : 'секунды'}`

const findCount = (L: number): number => Math.round(atLevel(3, 6, 10, L))
const countTerms = (L: number): number => genCount('x', L, 1).problems[0]?.terms.length ?? 2
const countSecs = (L: number): number => genCount('x', L, 1).seconds
const blinkOf = (L: number) => genBlink('x', L, 1)
/** Сколько правил в ряду (см. stepsFor в next.ts). */
const nextRules = (L: number): number => (L <= 6 ? 1 : L <= 13 ? 2 : 3)
const RULES = ['', 'Одно правило в ряду', 'Два правила по очереди', 'Три правила по кругу']
const numbers = (n: number) => `${word(n)} ${plural(n, 'число', 'числа', 'чисел')}`
const figures = (n: number) => `${word(n)} ${plural(n, 'фигура', 'фигуры', 'фигур')}`
const sides = (n: number) => `${word(n)} ${plural(n, 'направление', 'направления', 'направлений')}`
const cells = (n: number) => `${word(n)} ${plural(n, 'клетка', 'клетки', 'клеток')}`
const places = (n: number) => `${word(n)} ${plural(n, 'место', 'места', 'мест')}`

/** «Четыре числа, 5 секунд» — без точки в конце. */
export function describeLevel(id: string, L: number): string {
  if (id === 'count') return cap(`${numbers(countTerms(L))}, ${secs(countSecs(L))}`)
  if (id === 'blink') return cap(sides(blinkOf(L).dirs))
  if (id === 'find') { const s = genFind('x', L, 1); return cap(`${figures(findCount(L))}, поле ${s.grid} × ${s.grid}`) }
  if (id === 'shift') return `Правило меняется раз в ${shiftInterval(L)} ${plural(shiftInterval(L), 'карточку', 'карточки', 'карточек')}, ${secs(shiftSeconds(L))}`
  if (id === 'next') return RULES[nextRules(L)] as string
  if (id === 'order') return cap(`${cells(forwardLength(L))}${L >= 5 ? `, с конца — ${word(reverseLength(L))}` : ''}`)
  if (id === 'palace') return cap(places(palaceLength(L)))
  return ''
}

/** Что стало труднее между двумя уровнями — одной фразой; ничего не изменилось — пустая строка. */
export function changeText(id: string, from: number, to: number): string {
  if (to <= from) return ''
  const was = (a: number, b: number, f: (n: number) => string): string => (a === b ? '' : `Раньше было ${f(a)}. Сейчас — ${word(b)}.`)
  if (id === 'count') return was(countTerms(from), countTerms(to), numbers) || (countSecs(from) === countSecs(to) ? '' : `Раньше на ответ было ${countSecs(from)} с. Сейчас — ${countSecs(to)} с.`)
  if (id === 'blink') {
    const a = blinkOf(from), b = blinkOf(to)
    return was(a.dirs, b.dirs, sides) || (a.flashMs === b.flashMs ? '' : `Вспышка стала короче: была ${ru(a.flashMs / 1000)} с, сейчас ${ru(b.flashMs / 1000)} с.`)
  }
  if (id === 'find') return was(findCount(from), findCount(to), figures)
  if (id === 'shift') return shiftSeconds(from) === shiftSeconds(to) ? '' : `Раньше на ответ было ${ru(shiftSeconds(from))} с. Сейчас — ${ru(shiftSeconds(to))} с.`
  if (id === 'next') return nextRules(from) === nextRules(to) ? '' : `Раньше в ряду было ${nextRules(from) === 1 ? 'одно правило' : 'два правила'}. Сейчас — ${word(nextRules(to))}.`
  if (id === 'order') return was(forwardLength(from), forwardLength(to), cells)
  if (id === 'palace') return was(palaceLength(from), palaceLength(to), places)
  return ''
}
