import { plural } from '../lib/dates'

export const cardsWord = (n: number): string => plural(n, 'карточка', 'карточки', 'карточек')
/** «Познакомился с 4 карточками» */
export const cardsPhrase = (n: number): string => `Познакомился с ${n} ${plural(n, 'карточкой', 'карточками', 'карточками')}`
/** Отметка самого игрока: вспомнил без вариантов хотя бы через день. */
export const recalledLine = (words: number, countries: number): string => `Вспомнил сам после перерыва: слов ${words}, стран ${countries}`
