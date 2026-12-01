// Общее состояние игры: сохранение, «сегодня», тестовый режим. Читается через useSyncExternalStore.
import { minskDateKey, pairQuestion } from './lib/daily'
import { addDays, isDateKey } from './lib/dates'
import { answer, doneToday, type SetId } from './lib/piggy'
import type { Progress } from './lib/progress'
import type { ProbeRecord, TrainingData } from './lib/trainTypes'
import { dayShare, streakInfo, type DayRecord, type StreakInfo, type TaskResult } from './lib/score'
import { loadSave, setPersistence, writeSave, emptySave, type SaveData } from './storage'

const q = new URLSearchParams(globalThis.location?.search ?? '')
/** Тестовый режим: без сохранения и без Telegram, дату можно подставить. */
export const TEST = q.get('test') === '1'
let dateOverride: string | null = TEST && isDateKey(q.get('date')) ? q.get('date') : null
/** `&persist=1` — тестовый режим с настоящим сохранением (для проверки перезагрузки страницы). */
export const PERSIST = TEST && q.get('persist') === '1'
if (TEST && !PERSIST) setPersistence(false)

let save: SaveData = loadSave()
let tick = 0
const subs = new Set<() => void>()
const emit = () => { tick++; subs.forEach((f) => f()) }

export const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))
export const getTick = () => tick
export const getSave = () => save
export const today = (): string => dateOverride ?? minskDateKey()
/** Сколько ждём на показах (в тестовом режиме быстрее). */
export const speed = TEST ? Math.min(1, Math.max(0.05, Number(q.get('speed') ?? 0.1) || 0.1)) : 1

/** Тестовый режим: `&short=1` — в блоке один подход, в замере короткие наборы; `&plan=find,shift,next,order` — свои задания тренировки. */
export const SHORT = TEST && q.get('short') === '1'
export const PLAN_OVERRIDE: string[] | null = TEST && q.get('plan') ? (q.get('plan') as string).split(',') : null

/** Тестовый режим: `&choice=1` — на каждом повторении в Копилке выбор из 4 вариантов (иначе он выпадает примерно раз в четыре карточки). */
export const FORCE_CHOICE = TEST && q.get('choice') === '1'

/** Пересчитать «сегодня» (после полуночи по Минску). */
export const refresh = () => emit()

export function patch(p: Partial<Omit<SaveData, 'v'>>): void {
  save = { ...save, ...p }
  writeSave(save)
  emit()
}

export const getProgress = (): Progress | null => save.progress
export function setProgress(p: Progress | null): void {
  save = { ...save, progress: p }
  writeSave(save)
}

export const getTraining = (): TrainingData => save.training
/** Тренировка пишется после каждого ответа; экран не перерисовываем (ход держит сам экран). */
export function setTraining(t: TrainingData, notify = false): void {
  save = { ...save, training: t }
  writeSave(save)
  if (notify) emit()
}
export function addProbe(rec: ProbeRecord): void {
  save = { ...save, probes: [...save.probes, rec] }
  writeSave(save)
  emit()
}

/** Копилка: выбранные наборы (можно оба). */
export function setPiggySets(sets: SetId[]): void {
  save = { ...save, piggy: { ...save.piggy, sets } }
  writeSave(save)
  emit()
}
/** Копилка: записывает ответ по карточке сразу (вышел — ничего не потеряно) и считает дневные лимиты. */
export function answerPiggy(id: string, set: SetId, ok: boolean): void {
  const date = today()
  const prev = save.cards.find((c) => c.id === id)
  const next = answer(prev, id, set, ok, date)
  const cards = prev ? save.cards.map((c) => (c.id === id ? next : c)) : [...save.cards, next]
  const d = doneToday(save.piggy, date)
  save = { ...save, cards, piggy: { ...save.piggy, day: date, newDone: d.newDone + (prev ? 0 : 1), revDone: d.revDone + (prev ? 1 : 0), revOk: d.revOk + (prev && ok ? 1 : 0) } }
  writeSave(save)
  emit()
}

/** Записывает итог дня. Повторное прохождение в тот же день не засчитывается (false). */
export function commitDay(rec: DayRecord): boolean {
  if (save.days[rec.date]) return false
  save = { ...save, days: { ...save.days, [rec.date]: rec }, progress: save.progress?.date === rec.date ? null : save.progress }
  writeSave(save)
  emit()
  return true
}

export const yesterdayRecord = (date = today()): DayRecord | undefined => save.days[addDays(date, -1)]
export const getStreak = (): StreakInfo => streakInfo(Object.keys(save.days), today())

export function demoDays(end: string, n: number): Record<string, DayRecord> {
  const days: Record<string, DayRecord> = {}
  for (let i = n; i >= 1; i--) {
    const date = addDays(end, -i)
    const g = (base: number, tot: number): TaskResult => ({ total: tot, correct: Math.min(tot, Math.max(0, Math.round(tot * (base + (n - i) * 0.02 + ((i * 7) % 5) * 0.03)))) })
    days[date] = { date, memorized: true, yesterday: g(0.5, 5), tasks: { find: g(0.55, 6), blink: g(0.45, 8), count: g(0.6, 6) } }
  }
  return days
}

declare global {
  interface Window {
    mindloop?: {
      date(): string
      setDate(d: string): void
      save(): SaveData
      reset(): void
      loadDemo(includeToday?: boolean): void
      inject(p: Partial<SaveData>): void
      share: { last: string | null }
      blinkTarget: { x: number; y: number } | null
      dayShare(d: DayRecord): number | null
      pairQuestion(date: string, i: number): { word: string; options: string[]; answer: string }
    }
  }
}

if (TEST) {
  window.mindloop = {
    date: today,
    setDate(d) { if (isDateKey(d)) { dateOverride = d; emit() } },
    save: () => structuredClone(save),
    reset() { save = emptySave(); emit() },
    loadDemo(includeToday = false) {
      const days = demoDays(today(), 12)
      if (includeToday) days[today()] = { date: today(), memorized: true, yesterday: { correct: 4, total: 5 }, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 8, total: 8 }, count: { correct: 3, total: 6 } } }
      save = { ...save, days }
      emit()
    },
    inject(p) { save = { ...save, ...p }; emit() },
    share: { last: null },
    blinkTarget: null,
    dayShare,
    pairQuestion,
  }
}
