// «Капсула на завтра»: 3 пары «слово — значок», прогноз и сборка значка в другой день. Чистые функции без React: проверяются Vitest.
// Капсула хранится целиком (пары, время показа, прогноз, подсказки, ответы), а не восстанавливается из даты:
// поэтому её можно открыть через три дня, а набор слов можно менять, не ломая уже показанное.
import { CAPSULE_WORDS, STORIES } from './capsule-words'
import { minskDateKey, rngFor, shuffle } from './daily'
import { addDays, plural } from './dates'
import { ALL_GLYPHS, COLORS, SHAPES, parseGlyph } from './glyphs'

export const CAPSULE = {
  /** Пар в капсуле и сколько предлагаем после нескольких удачных. */
  size: 3,
  bigSize: 5,
  /** Открывается с новой даты по Минску и не раньше чем через 6 часов: десять минут через полночь — не «завтра». */
  minHours: 6,
  /** Неоткрытую храним неделю, потом предлагаем новую. */
  keepDays: 7,
  /** После скольких удачных капсул подряд предложить пять пар. */
  goodInRow: 3,
} as const

const HOUR = 3_600_000
const DAY = 24 * HOUR

export interface CapsulePair {
  word: string
  glyph: string
  /** Готовый образ от героя (у первой пары). */
  story?: string
  /** Вернулась из прошлой капсулы. */
  back?: boolean
}
/** Ответ по паре: что подтвердил игрок (null — «Не помню») и просил ли варианты. */
export interface CapsuleAnswer { glyph: string | null; hinted: boolean }
export interface Capsule {
  id: string
  /** Вызов какого дня её собрал. */
  day: string
  /** Дата по Минску и время, когда показали последнюю пару. */
  madeOn: string
  madeAt: number
  pairs: CapsulePair[]
  /** Прогноз игрока; null — «Без прогноза»; нет поля — ещё не спросили. */
  forecast?: number | null
  answers: CapsuleAnswer[]
  /** По текущей паре уже показаны варианты. Пишется сразу: перезапуск подсказку не отменяет. */
  hintNow: boolean
  /** Когда открыли первый раз. */
  openedAt?: number
  /** Когда приняли последний ответ. */
  doneAt?: number
  /** Итог уже в истории; капсула лежит только для экрана «Итог», который ещё не открывали. */
  closed?: true
  /** Метка «Итогов теста»: 1 — первая капсула теста, 2 — следующие. */
  pt?: 1 | 2
}
/** Итог закрытой капсулы для «Моих результатов». */
export interface CapsuleDone { day: string; openedOn: string; hours: number; size: number; forecast: number | null; built: number; hinted: number; missed: number; words: string[]; /** День последнего ответа (у капсул из старых версий его нет). */ doneOn?: string }

export type Outcome = 'built' | 'hinted' | 'missed'
export const outcomeOf = (pair: CapsulePair, a: CapsuleAnswer): Outcome => (a.glyph !== pair.glyph ? 'missed' : a.hinted ? 'hinted' : 'built')

export function counts(c: Capsule): { built: number; hinted: number; missed: number } {
  const r = { built: 0, hinted: 0, missed: 0 }
  c.pairs.forEach((p, i) => { const a = c.answers[i]; if (a) r[outcomeOf(p, a)]++ })
  return r
}
export const isDone = (c: Capsule): boolean => c.answers.length >= c.pairs.length

// ---------- когда открывать ----------
export type CapsuleStatus = { kind: 'ready' } | { kind: 'early'; from: number } | { kind: 'old' } | { kind: 'done' }

/** Начало даты по Минску (UTC+3) в миллисекундах. */
const minskMidnight = (day: string): number => Date.parse(`${day}T00:00:00+03:00`)
export const minskDay = (at: number): string => minskDateKey(new Date(at))
/** С какого момента можно открыть: новая дата по Минску и минимум 6 часов после показа. */
export const opensAt = (c: Capsule): number => Math.max(minskMidnight(addDays(c.madeOn, 1)), c.madeAt + CAPSULE.minHours * HOUR)

/** Капсулу уже открыли: слово показано, даже если ответа ещё нет. Срок хранения её больше не касается. */
export const isOpened = (c: Capsule): boolean => !!c.openedAt || c.answers.length > 0 || c.hintNow

export function statusOf(c: Capsule, now: number): CapsuleStatus {
  if (isDone(c)) return { kind: 'done' }
  if (isOpened(c)) return { kind: 'ready' } // уже открыта: доигрываем в любое время
  if (now < opensAt(c)) return { kind: 'early', from: opensAt(c) }
  return now - c.madeAt > CAPSULE.keepDays * DAY ? { kind: 'old' } : { kind: 'ready' }
}

/** «7 часов», «3 дня»: настоящий перерыв, а не разница дат. */
export function gapText(ms: number): string {
  const h = Math.max(0, Math.floor(ms / HOUR))
  if (h < 1) return 'меньше часа'
  if (h < 24) return `${h} ${plural(h, 'час', 'часа', 'часов')}`
  const d = Math.round(h / 24)
  return `${d} ${plural(d, 'день', 'дня', 'дней')}`
}
/** «прошёл 1 день», «прошло 3 дня». */
export const passedText = (ms: number): string => { const t = gapText(ms); return ms < HOUR ? 'меньше часа назад' : `${plural(parseInt(t, 10), 'прошёл', 'прошло', 'прошло')} ${t}` }
/** «07:30» по часам телефона: игрок сверяет время с ними, а не с Минском. */
export const clockText = (at: number): string => { const d = new Date(at); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

// ---------- сборка новой ----------
export interface MakeInput { day: string; size: number; carry: CapsulePair | null; recent: string[]; seed: string }

/** Пары новой капсулы: первая — с готовым образом, одна может вернуться из прошлой, остальные — новые.
 *  Слова не повторяются с недавними, чтобы у одного слова не было двух значков сразу; формы и цвета внутри капсулы стараемся не повторять. */
export function makePairs({ day, size, carry, recent, seed }: MakeInput): CapsulePair[] {
  const r = rngFor(day, `capsule:${seed}`)
  const out: CapsulePair[] = []
  const usedWord = new Set(carry ? [carry.word] : [])
  const clash = (g: string): number => {
    const x = parseGlyph(g)
    return [...out, ...(carry ? [carry] : [])].reduce((n, p) => { const y = parseGlyph(p.glyph); return n + (p.glyph === g ? 10 : 0) + (x.shape === y.shape ? 1 : 0) + (x.color === y.color ? 1 : 0) }, 0)
  }
  const fresh = <T extends { word: string }>(list: T[]): T[] => {
    const free = list.filter((x) => !usedWord.has(x.word))
    const notRecent = free.filter((x) => !recent.includes(x.word))
    // всё недавнее — берём то, что было раньше других
    return notRecent.length ? notRecent : [...free].sort((a, b) => recent.lastIndexOf(a.word) - recent.lastIndexOf(b.word))
  }
  const best = <T>(list: T[], cost: (x: T) => number): T => list.reduce((m, x) => (cost(x) < cost(m) ? x : m))

  const story = best(fresh(shuffle(STORIES, r)), (s) => clash(s.glyph))
  out.push({ word: story.word, glyph: story.glyph, story: story.text })
  usedWord.add(story.word)
  if (carry) out.push({ word: carry.word, glyph: carry.glyph, back: true, ...(carry.story ? { story: carry.story } : {}) })
  const words = fresh(shuffle(CAPSULE_WORDS, r).map((word) => ({ word })))
  for (const { word } of words) {
    if (out.length >= size) break
    out.push({ word, glyph: best(shuffle(ALL_GLYPHS, r), clash) })
    usedWord.add(word)
  }
  return out
}

/** Капсула появляется, когда показаны все пары, и живёт отдельно от хода вызова. */
export const newCapsule = (day: string, madeOn: string, madeAt: number, pairs: CapsulePair[]): Capsule => ({ id: `${day}:${madeAt.toString(36)}`, day, madeOn, madeAt, pairs, answers: [], hintNow: false })

// ---------- ответы ----------
/** Шесть целых значков для подсказки: три формы в двух цветах или две формы в трёх. Каждая форма и каждый цвет встречаются поровну,
 *  поэтому сам набор верный значок не выдаёт. Порядок не меняется при перезапуске. */
export function hintOptions(c: Capsule, i: number): string[] {
  const pair = c.pairs[i]
  if (!pair) return []
  const r = rngFor(c.id, `hint${i}`)
  const { shape, color } = parseGlyph(pair.glyph)
  const wide = r() < 0.5
  const shapes = [shape, ...shuffle(SHAPES.filter((x) => x !== shape), r).slice(0, wide ? 2 : 1)]
  const colors = [color, ...shuffle(COLORS.filter((x) => x !== color), r).slice(0, wide ? 1 : 2)]
  return shuffle(shapes.flatMap((s) => colors.map((c) => `${s}-${c}`)), r)
}

export const open = (c: Capsule, now: number): Capsule => (c.openedAt ? c : { ...c, openedAt: now })
export const askHint = (c: Capsule): Capsule => (isDone(c) ? c : { ...c, hintNow: true })
/** Первое подтверждение окончательное: ответ пишется один раз, лишние не принимаются. */
export function answerPair(c: Capsule, i: number, glyph: string | null, now?: number): Capsule {
  if (i !== c.answers.length || isDone(c)) return c
  const n: Capsule = { ...c, answers: [...c.answers, { glyph, hinted: c.hintNow }], hintNow: false }
  return isDone(n) && now ? { ...n, doneAt: now } : n
}

/** Что совпало, если не угадал: «Форма совпала», «Цвет совпал». */
export function partText(pair: CapsulePair, glyph: string | null): string {
  if (!glyph || glyph === pair.glyph) return ''
  const a = parseGlyph(pair.glyph)
  const b = parseGlyph(glyph)
  return a.shape === b.shape ? 'Форма совпала, цвет другой.' : a.color === b.color ? 'Цвет совпал, форма другая.' : ''
}

/** Одна пара вернётся в следующую капсулу: первая ошибка, а если ошибок нет — первая с подсказкой. */
export function carryFrom(c: Capsule): CapsulePair | null {
  const find = (o: Outcome) => c.pairs.find((p, i) => { const a = c.answers[i]; return !!a && outcomeOf(p, a) === o })
  const p = find('missed') ?? find('hinted')
  return p ? { word: p.word, glyph: p.glyph, ...(p.story ? { story: p.story } : {}) } : null
}

export function toDone(c: Capsule, openedOn: string, doneOn?: string): CapsuleDone {
  return { ...(doneOn ? { doneOn } : {}), day: c.day, openedOn, hours: Math.floor(((c.openedAt ?? c.madeAt) - c.madeAt) / HOUR), size: c.pairs.length, forecast: c.forecast ?? null, ...counts(c), words: c.pairs.map((p) => p.word) }
}

const NUM = ['ноль', 'одну', 'две', 'три', 'четыре', 'пять']
/** «две», «пять» — сколько пар; `cap` — с большой буквы. */
export const numWord = (n: number, cap = false): string => { const t = NUM[n] ?? `${n}`; return cap ? t.charAt(0).toUpperCase() + t.slice(1) : t }
export const pairsWord = (n: number): string => plural(n, 'пару', 'пары', 'пар')
/** «Завтра откроем капсулу и вспомним три пары. Твой прогноз — две.» */
export function tomorrowText(c: Capsule): string {
  const f = c.forecast ?? null
  return `Завтра откроем капсулу и вспомним ${numWord(c.pairs.length)} ${pairsWord(c.pairs.length)}.${f === null ? '' : ` Твой прогноз — ${f === 1 ? 'одна' : numWord(f)}.`}`
}

/** «Прогноз — 2. Собрал 2 из 3. Ещё одну узнал с подсказкой.» Три числа всегда сходятся с размером капсулы. */
/** Под счётом «Собрал N из M»: прогноз, что узнал с подсказкой и что не получилось. */
export function resultLine(d: Pick<CapsuleDone, 'size' | 'forecast' | 'built' | 'hinted' | 'missed'>): string {
  const parts = d.forecast === null ? [] : [`Прогноз был — ${d.forecast}.`]
  if (d.hinted > 0) parts.push(`${d.built > 0 ? 'Ещё ' : ''}${d.hinted === 1 ? 'одна' : numWord(d.hinted)} — с подсказкой.`)
  if (d.missed > 0) parts.push(d.missed === 1 ? 'одна пока не получилась.' : `${numWord(d.missed)} пока не получились.`)
  return parts.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(' ')
}

/** Предложить пять пар: три последние капсулы закрыты почти без ошибок (сам собрал все пары или все, кроме одной). */
export const readyForBig = (log: CapsuleDone[]): boolean => log.length >= CAPSULE.goodInRow && log.slice(-CAPSULE.goodInRow).every((d) => d.built >= d.size - 1)

/** Слова последних капсул: их пока не берём, чтобы связи не путались. */
export const recentWords = (log: CapsuleDone[], current: Capsule | null): string[] => [...log.slice(-12).flatMap((d) => d.words), ...(current ? current.pairs.map((p) => p.word) : [])]
