import { plural } from '../lib/dates'

export const cardsWord = (n: number): string => plural(n, 'карточка', 'карточки', 'карточек')
/** «Выучено слов: 5, стран: 2» */
export const learnedLine = (words: number, countries: number): string => `Выучено слов: ${words}, стран: ${countries}`
