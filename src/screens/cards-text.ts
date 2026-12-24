import { plural } from '../lib/dates'

export const cardsWord = (n: number): string => plural(n, 'карточка', 'карточки', 'карточек')
/** «Знакомых карточек: 4» */
export const cardsPhrase = (n: number): string => `Знакомых карточек: ${n}`
/** Отметка самого игрока: вспомнил без вариантов хотя бы через день. */
export const recalledLine = (words: number, countries: number): string => `Без подсказки после перерыва: слов ${words}, стран ${countries}`
