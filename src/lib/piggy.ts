// «Копилка»: карточки по коробкам Лейтнера. Чистые функции без React и без данных наборов: проверяются Vitest.
// Карточка — запись `CardState` по id (`w:слово`, `c:КОД`). Новая карточка в сохранении появляется после первого ответа.
import { CONFIG } from '../config'
import { hashString, mulberry32 } from './daily'
import { addDays } from './dates'

export type SetId = 'words' | 'countries'
export const SET_IDS: SetId[] = ['words', 'countries']
export const SET_TITLE: Record<SetId, string> = { words: 'Английские слова', countries: 'Страны и столицы' }
export const SET_HINT: Record<SetId, string> = { words: 'слово и перевод, с примером', countries: 'страна и столица, с флагом' }
/** Сколько карточек в наборе. Данные грузятся лениво, а число нужно главному экрану сразу; сверяется тестом с данными. */
export const SET_SIZE: Record<SetId, number> = { words: 311, countries: 193 }
const PREFIX: Record<SetId, string> = { words: 'w:', countries: 'c:' }

export const cardId = (set: SetId, key: string): string => PREFIX[set] + key
export const setOfId = (id: string): SetId | null => (id.startsWith('w:') ? 'words' : id.startsWith('c:') ? 'countries' : null)

const BOXES = CONFIG.piggy.intervals.length
/** Коробка, из которой карточка считается выученной: дошла до промежутка в 30 дней. */
export const LEARNED_BOX = BOXES

export interface CardState {
  id: string
  set: SetId
  /** 1..5; промежуток до следующего показа — CONFIG.piggy.intervals[box - 1]. */
  box: number
  /** Дата следующего показа (по Минску). */
  due: string
  /** Сколько раз отвечал. Чётное — показываем «вперёд» (слово → перевод), нечётное — «назад». */
  seen: number
  /** Дата последнего ответа. */
  last: string
}

export interface PiggyData {
  /** Выбранные наборы (можно оба). Пусто — набор ещё не выбран. */
  sets: SetId[]
  /** День, к которому относятся счётчики, и сколько уже сделано в этот день. */
  day: string
  newDone: number
  revDone: number
  /** Из повторений за день — сколько вспомнил (для итога после продолжения). */
  revOk: number
}
export const emptyPiggy = (): PiggyData => ({ sets: [], day: '', newDone: 0, revDone: 0, revOk: 0 })

/** Счётчики на дату: в новый день начинаются с нуля. */
export function doneToday(p: PiggyData, date: string): { newDone: number; revDone: number; revOk: number } {
  return p.day === date ? { newDone: p.newDone, revDone: p.revDone, revOk: p.revOk } : { newDone: 0, revDone: 0, revOk: 0 }
}

/** Новое состояние карточки после ответа. Новая карточка («Знакомство»: обе стороны сразу, «Запомнил») — коробка 1, вернётся завтра;
 *  вспоминать её спросим в следующий раз. Повторение: «Вспомнил» — на коробку выше (после 5-й остаётся в ней), «Не вспомнил» — в первую. */
export function answer(prev: CardState | undefined, id: string, set: SetId, ok: boolean, date: string): CardState {
  const box = !prev || !ok ? 1 : Math.min(prev.box + 1, BOXES)
  return { id, set, box, due: addDays(date, CONFIG.piggy.intervals[box - 1] as number), seen: (prev?.seen ?? 0) + 1, last: date }
}

/** Выучено: карточка сейчас в последней коробке (30 дней). Это значит, что её вспомнили после перерыва в 14 дней;
 *  сорвался на повторении — карточка вернулась в первую коробку и из «выученных» уходит. */
export const isLearned = (c: CardState): boolean => c.box >= LEARNED_BOX
export function learnedCount(cards: CardState[], set?: SetId): number {
  return cards.filter((c) => isLearned(c) && (!set || c.set === set)).length
}
/** Сколько карточек в каждой коробке (индекс 0 — коробка 1). */
export function boxCounts(cards: CardState[]): number[] {
  const r = Array.from({ length: BOXES }, () => 0)
  for (const c of cards) if (c.box >= 1 && c.box <= BOXES) r[c.box - 1] = (r[c.box - 1] ?? 0) + 1
  return r
}

/** Карточки, срок которых пришёл (по дате Минска): самые давние первыми. */
export function dueCards(cards: CardState[], sets: SetId[], date: string): CardState[] {
  return cards.filter((c) => sets.includes(c.set) && c.due <= date).sort((a, b) => (a.due === b.due ? (a.id < b.id ? -1 : 1) : a.due < b.due ? -1 : 1))
}

export interface DayCounts { reviews: number; news: number }
/** Сколько карточек ждёт сегодня с учётом дневных лимитов. `unseen` — сколько ещё не виденных карточек в каждом выбранном наборе. */
export function dayCounts(cards: CardState[], p: PiggyData, date: string, unseen: Record<SetId, number>): DayCounts {
  const d = doneToday(p, date)
  const reviews = Math.min(dueCards(cards, p.sets, date).length, Math.max(0, CONFIG.piggy.maxReview - d.revDone))
  const pool = p.sets.reduce((s, id) => s + Math.max(0, unseen[id]), 0)
  return { reviews, news: Math.min(pool, Math.max(0, CONFIG.piggy.maxNew - d.newDone)) }
}

/** Сколько карточек в наборе ещё не показывали (по числу ответов, без загрузки данных). */
export const unseenOf = (cards: CardState[]): Record<SetId, number> => ({
  words: SET_SIZE.words - cards.filter((c) => c.set === 'words').length,
  countries: SET_SIZE.countries - cards.filter((c) => c.set === 'countries').length,
})

/** Сколько карточек вернётся завтра (с учётом дневного лимита повторений): все, срок которых наступит к завтрашнему дню. */
export function tomorrowCount(cards: CardState[], sets: SetId[], date: string): number {
  return Math.min(dueCards(cards, sets, addDays(date, 1)).length, CONFIG.piggy.maxReview)
}

/** Ближайшая дата, на которую назначено повторение (после сегодня), или null. */
export function nextDueDate(cards: CardState[], sets: SetId[], date: string): string | null {
  const later = cards.filter((c) => sets.includes(c.set) && c.due > date).map((c) => c.due).sort()
  return later[0] ?? null
}

export type Dir = 'fwd' | 'rev'
/** Направление по числу ответов: первый раз — слово → перевод (страна → столица), второй — наоборот, и так по очереди. */
export const directionOf = (seen: number): Dir => (seen % 2 === 0 ? 'fwd' : 'rev')

/** Выбор из 4 вариантов вместо самооценки: только для повторений (на новой карточке догадка ничего не проверяет).
 *  Решение принимается по карточке и дате, а не случайно: после перезагрузки вопрос остаётся тем же. */
export function wantsChoice(c: CardState | undefined, date: string, forced = false): boolean {
  if (!c) return false
  if (forced) return true
  return hashString(`choice:${c.id}:${date}:${c.seen}`) % CONFIG.piggy.choiceEvery === 0
}

/** Постоянный «перемешанный» порядок новых карточек: у всех одинаковый, не зависит от даты. */
export const mixedKey = (id: string): number => hashString(`order:${id}`)

/** Какие новые карточки показать сегодня: поочерёдно из выбранных наборов, в порядке `order` каждого набора. */
export function pickNew(order: Record<SetId, string[]>, seenIds: Set<string>, sets: SetId[], count: number): string[] {
  const lists = sets.map((s) => order[s].filter((id) => !seenIds.has(id)))
  const out: string[] = []
  for (let i = 0; out.length < count && lists.some((l) => i < l.length); i++) {
    for (const l of lists) {
      const id = l[i]
      if (id !== undefined && out.length < count) out.push(id)
    }
  }
  return out
}

export interface ChoiceQuestion { options: string[]; correct: number }
export interface ChoicePoolItem { text: string; /** Часть речи (слова) или часть света (страны): чужой вариант берём из той же. */ group?: string }

/** Составной ответ («Претория, Кейптаун и Блумфонтейн», «пол, этаж»): по форме он выделяется, поэтому похожие на него ищем среди таких же. */
const compound = (t: string): boolean => /, | и /.test(t)

/** Чем меньше, тем больше чужой вариант похож на верный: та же часть речи (часть света), та же форма, близкая длина. */
export function likeness(answerText: string, group: string | undefined, o: ChoicePoolItem): number {
  return Math.abs(o.text.length - answerText.length) + (o.group === group ? 0 : 100) + (compound(o.text) === compound(answerText) ? 0 : 8)
}

/** Чужой вариант считается «достаточно похожим», если у него та же часть речи (часть света), та же форма и длина отличается не больше чем на 3 знака. */
export const NEAR = 3

/** Четыре варианта: верный и три похожих на него чужих того же набора. Если достаточно «достаточно похожих» (`NEAR`) — берём случайные из них,
 *  чтобы верный нельзя было найти по длине, форме или части речи; иначе — самые похожие. Выбор и перемешивание — по зерну, при перезагрузке тот же. */
export function makeChoice(answerText: string, pool: ChoicePoolItem[], group: string | undefined, seed: string): ChoiceQuestion {
  const rng = mulberry32(hashString(seed))
  const uniq = [...new Map(pool.filter((p) => p.text !== answerText).map((p) => [p.text, p])).values()]
  const ranked = uniq.map((p) => ({ p, k: likeness(answerText, group, p) })).sort((a, b) => a.k - b.k)
  const near = ranked.filter((r) => r.k <= NEAR)
  const from = near.length >= 3 ? near : ranked.slice(0, 6)
  const shuffle = <T,>(a: T[]): T[] => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [r[i], r[j]] = [r[j] as T, r[i] as T] } return r }
  const wrong = shuffle(from).slice(0, 3).map((r) => r.p.text)
  const options = shuffle([answerText, ...wrong])
  return { options, correct: options.indexOf(answerText) }
}
