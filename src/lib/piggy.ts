// «Копилка»: карточки по коробкам Лейтнера. Чистые функции без React и без данных наборов: проверяются Vitest.
// Карточка — запись `CardState` по id (`w:слово`, `c:КОД`). Новая карточка в сохранении появляется после первого ответа.
import { CONFIG } from '../config'
import { hashString, mulberry32 } from './daily'
import { addDays, daysBetween } from './dates'
import type { Lesson } from './lesson'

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
  /** Сколько раз вспомнил сам (по своей оценке) и сколько раз узнал среди вариантов. У карточек из старых версий этого нет: не досочиняем. */
  self?: number
  pick?: number
  /** Самый длинный перерыв в днях, после которого вспомнил сам. */
  gap?: number
  /** В какую сторону спросить в следующий раз. Нет поля — по чётности `seen`. */
  dir?: Dir
  /** В прошлый раз не вспомнил или угадал: вернём тот же вопрос, без вариантов. */
  again?: true
}
/** Как ответил: вспомнил сам или выбрал из четырёх. */
export type AnswerMode = 'self' | 'pick'

export interface PiggyData {
  /** Выбранные наборы (можно оба). Пусто — набор ещё не выбран. */
  sets: SetId[]
  /** День, к которому относятся счётчики, и сколько уже сделано в этот день. */
  day: string
  newDone: number
  revDone: number
  /** Из повторений за день — сколько вспомнил (для итога после продолжения). */
  revOk: number
  /** Черновик сегодняшнего урока. */
  lesson?: Lesson
}
export const emptyPiggy = (): PiggyData => ({ sets: [], day: '', newDone: 0, revDone: 0, revOk: 0 })

/** Счётчики на дату: в новый день начинаются с нуля. */
export function doneToday(p: PiggyData, date: string): { newDone: number; revDone: number; revOk: number } {
  return p.day === date ? { newDone: p.newDone, revDone: p.revDone, revOk: p.revOk } : { newDone: 0, revDone: 0, revOk: 0 }
}

/** Новое состояние карточки после ответа. Новая карточка («Знакомство»: обе стороны сразу, «Запомнил») — коробка 1, вернётся завтра;
 *  вспоминать её спросим в следующий раз. Повторение: «Вспомнил» — на коробку выше (после 5-й остаётся в ней), «Не вспомнил» — в первую. */
export function answer(prev: CardState | undefined, id: string, set: SetId, ok: boolean, date: string, mode: AnswerMode = 'self'): CardState {
  const box = !prev || !ok ? 1 : Math.min(prev.box + 1, BOXES)
  const { dir: _d, again: _a, ...old } = prev ?? {}
  void _d; void _a
  const next: CardState = { ...old, id, set, box, due: addDays(date, CONFIG.piggy.intervals[box - 1] as number), seen: (prev?.seen ?? 0) + 1, last: date }
  if (prev && ok) {
    next[mode] = (prev[mode] ?? 0) + 1
    if (mode === 'self' && prev.last) next.gap = Math.max(prev.gap ?? 0, daysBetween(prev.last, date))
  }
  // вспомнил — в следующий раз спросим в другую сторону; нет — вернём именно этот вопрос
  return prev ? turn(next, ok ? flip(dirOf(prev)) : dirOf(prev), !ok) : next
}
const flip = (d: Dir): Dir => (d === 'fwd' ? 'rev' : 'fwd')
const turn = (c: CardState, dir: Dir, again: boolean): CardState => {
  const { dir: _d, again: _a, ...rest } = c
  void _d; void _a
  return { ...rest, ...(dir === directionOf(c.seen) ? {} : { dir }), ...(again ? { again: true as const } : {}) }
}
/** «Угадал» после верного выбора: успехом не считаем и спросим завтра, но прежнюю коробку не отнимаем — один неуверенный ответ не отменяет старых.
 *  `prev` — карточка до этого ответа: после пятой коробки просто вычесть единицу нельзя. */
export function guessed(c: CardState, prev: CardState, date: string): CardState {
  const { pick: _p, ...rest } = c
  void _p
  return turn({ ...rest, box: prev.box, due: addDays(date, 1), ...(prev.pick === undefined ? {} : { pick: prev.pick }) }, dirOf(prev), true)
}

/** Что про карточку известно на самом деле. «old» — отвечал в старой версии, где формат ответа не записывался. */
export type Stage = 'met' | 'pick' | 'self' | 'after14' | 'after30' | 'old'
export const STAGES: { id: Stage; title: string }[] = [
  { id: 'met', title: 'Познакомился' },
  { id: 'pick', title: 'Узнал из вариантов' },
  { id: 'self', title: 'Вспомнил сам' },
  { id: 'after14', title: 'Вспомнил сам после 14 дней' },
  { id: 'after30', title: 'Вспомнил сам после 30 дней' },
  { id: 'old', title: 'Повторял раньше, как именно — не записано' },
]
export function stageOf(c: CardState): Stage {
  if ((c.gap ?? 0) >= 30) return 'after30'
  if ((c.gap ?? 0) >= 14) return 'after14'
  if (c.self) return 'self'
  if (c.pick) return 'pick'
  return c.box > 1 ? 'old' : 'met'
}
export function stageCounts(cards: CardState[]): { title: string; n: number }[] {
  return STAGES.map((s) => ({ title: s.title, n: cards.filter((c) => stageOf(c) === s.id).length })).filter((s) => s.n > 0)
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

/** `later` — срок пришёл, но в дневной лимит не поместилось: ждёт до завтра. `newMax` — сколько новых положено на весь этот день. */
export interface DayCounts { reviews: number; news: number; later: number; newMax: number }
/** Сколько новых дать за день: до четырёх, пока вместе с повторениями на начало дня выходит не больше плана. */
export const newLimit = (dueAtStart: number): number => Math.min(CONFIG.piggy.maxNew, Math.max(0, CONFIG.piggy.dayPlan - dueAtStart))
/** Сколько карточек ждёт сегодня: сначала повторения, потом новые. `unseen` — сколько ещё не виденных карточек в каждом выбранном наборе.
 *  Повторения «на начало дня» — оставшиеся сейчас плюс уже сделанные сегодня: выход и новый вход не дают ещё новых. */
export function dayCounts(cards: CardState[], p: PiggyData, date: string, unseen: Record<SetId, number>): DayCounts {
  const d = doneToday(p, date)
  const due = dueCards(cards, p.sets, date).length
  const reviews = Math.min(due, Math.max(0, CONFIG.piggy.maxReview - d.revDone))
  const pool = p.sets.reduce((s, id) => s + Math.max(0, unseen[id]), 0)
  const newMax = newLimit(due + d.revDone)
  return { reviews, news: Math.min(pool, Math.max(0, newMax - d.newDone)), later: due - reviews, newMax }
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
/** Направление следующего вопроса по карточке: после ошибки — то же, что было. */
export const dirOf = (c: Pick<CardState, 'seen' | 'dir'>): Dir => c.dir ?? directionOf(c.seen)

/** Выбор из 4 вариантов вместо самооценки: только для повторений (на новой карточке догадка ничего не проверяет).
 *  Решение принимается по карточке и дате, а не случайно: после перезагрузки вопрос остаётся тем же. */
export function wantsChoice(c: CardState | undefined, date: string, forced = false): boolean {
  if (!c || c.again) return false
  if (forced) return true
  return hashString(`choice:${c.id}:${date}:${c.seen}`) % CONFIG.piggy.choiceEvery === 0
}

/** Постоянный «перемешанный» порядок новых карточек: у всех одинаковый, не зависит от даты. */
export const mixedKey = (id: string): number => hashString(`order:${id}`)

/** Из каких наборов брать новые, по порядку: каждый раз — тот, с которым сегодня знакомились меньше (поровну — слова первыми).
 *  Набор кончился — остаток из другого. `met` — сколько знакомств уже было сегодня, поэтому выход и новый вход порядок не ломают. */
export function newSets(sets: SetId[], met: Record<SetId, number>, left: Record<SetId, number>, count: number): SetId[] {
  const m = { ...met }, l = { ...left }
  const out: SetId[] = []
  while (out.length < count) {
    const s = sets.filter((x) => l[x] > 0).sort((a, b) => m[a] - m[b] || SET_IDS.indexOf(a) - SET_IDS.indexOf(b))[0]
    if (!s) break
    out.push(s); m[s]++; l[s]--
  }
  return out
}
/** Какие новые карточки показать сегодня: в порядке `order` каждого набора. */
export function pickNew(order: Record<SetId, string[]>, seenIds: Set<string>, sets: SetId[], count: number, met: Record<SetId, number> = { words: 0, countries: 0 }): string[] {
  const list = { words: order.words.filter((id) => !seenIds.has(id)), countries: order.countries.filter((id) => !seenIds.has(id)) }
  const at = { words: 0, countries: 0 }
  return newSets(sets, met, { words: list.words.length, countries: list.countries.length }, count).map((s) => list[s][at[s]++] as string)
}
/** Сколько карточек набора вспомнил сам после перерыва хотя бы в день. */
export const recalledCount = (cards: CardState[], set?: SetId): number => cards.filter((c) => (c.gap ?? 0) >= 1 && (!set || c.set === set)).length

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
