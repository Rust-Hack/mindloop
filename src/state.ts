// Общее состояние игры: сохранение, «сегодня», тестовый режим. Читается через useSyncExternalStore.
import { carryFrom, isDone, minskDay, newCapsule, open, statusOf, toDone, type Capsule, type CapsuleDone, type CapsulePair } from './lib/capsule'
import { minskDateKey, pairQuestion } from './lib/daily'
import { addDays, isDateKey } from './lib/dates'
import { isHard, lessonOn, type First, type Lesson, type Open } from './lib/lesson'
import { answer, doneToday, guessed, type AnswerMode, type CardState, type SetId } from './lib/piggy'
import * as pilot from './lib/pilot'
import { addTo, type Miss } from './lib/misses'
import { currentStep, isStarted, startProgress, type Progress } from './lib/progress'
import { isEmptyStart } from './lib/training'
import type { ProbeRecord, TrainingData, Trial } from './lib/trainTypes'
import { dayShare, streakInfo, type DayRecord, type StreakInfo, type TaskResult } from './lib/score'
import type { FriendsData } from './lib/friends'
import { changedOutside, emptySave, isPersistent, loadSave, pilotStored, setPersistence, storageWorks, writeSave, type SaveData } from './storage'

const q = new URLSearchParams(globalThis.location?.search ?? '')
/** Тестовый режим: без сохранения и без Telegram, дату можно подставить. */
export const TEST = q.get('test') === '1'
/** Защита от второго касания: в проверках нажатия идут подряд быстрее пальца, поэтому там она включается отдельно (`&taps=1`). */
export const TAPS = !TEST || q.get('taps') === '1'
/** Проверка первого знакомства: в тестовом режиме оно само не показывается. */
export const WELCOME = TEST && q.get('welcome') === '1'
/** Тестовый режим: `&news=1` — показывать «Что нового» (в остальных проверках его нет). */
export const NEWS = !TEST || q.get('news') === '1'
let dateOverride: string | null = TEST && isDateKey(q.get('date')) ? q.get('date') : null
/** `&persist=1` — тестовый режим с настоящим сохранением (для проверки перезагрузки страницы). */
export const PERSIST = TEST && q.get('persist') === '1'
if (TEST && !PERSIST) setPersistence(false)

/** Последний ответ капсулы дан — итог сразу уходит в историю, а пара на возврат откладывается. Сама капсула остаётся до экрана «Итог» и второй раз не считается.
 *  Так же доводится капсула из версии 1.0, где итог записывался только по кнопке. */
function settled(s: SaveData): SaveData {
  const c = s.capsule
  if (!c || c.closed || !isDone(c)) return s
  const { pt: _pt, ...rest } = c
  void _pt
  return { ...s, capsules: [...s.capsules, toDone(c, minskDay(c.openedAt ?? nowMs()), c.doneAt ? minskDay(c.doneAt) : undefined)], carry: carryFrom(c), capsule: { ...rest, closed: true } }
}

let save: SaveData = emptySave()
let tick = 0
const subs = new Set<() => void>()
const emit = () => { tick++; subs.forEach((f) => f()) }

/** Игру открыли ещё в одном окне, и оно уже записало своё: здесь больше ничего не пишем, просим обновить. */
let conflict = false
export const hasConflict = (): boolean => conflict

/** Итог теста удалили, а телефон это не записал: в этом окне счёта уже нет, но в сохранении отчёт ещё лежит и вернётся при новом запуске. */
let undeleted = false
export const deleteFailed = (): boolean => undeleted

/** Последнее сохранение не дошло до телефона: прогресс живёт, пока игра открыта. */
let lost = false
export const saveLost = (): boolean => lost

/** Записать новое состояние вместе со счётчиками «Итогов теста» — одним сохранением. true — дошло до хранилища. */
function commit(next: SaveData, ev?: pilot.Event): boolean {
  if (conflict || changedOutside()) { conflict = true; emit(); return false }
  const date = today()
  let p = save.pilot ? pilot.settle(save.pilot, save.capsule, date) : null
  if (p && ev && pilot.counting(p, date)) p = ev(p, { day: pilot.dayNo(p, date), now: nowMs() })
  return store({ ...next, pilot: p })
}
/** Кому сказать, что сохранение изменилось: копия в облаке. */
let stored: (() => void) | null = null
export const onStored = (f: () => void): void => { stored = f }

function store(next: SaveData): boolean {
  save = next
  const ok = writeSave(save)
  stored?.()
  lost = !ok && isPersistent()
  if (ok && !save.pilot) undeleted = false
  if (!ok && isPersistent() && save.pilot && !save.pilot.over && !save.pilot.gap) save = { ...save, pilot: { ...save.pilot, gap: true } }
  return ok
}
/** То же, но при сбое записи возвращаем всё как было. Если записало другое окно — не трогаем: там его свежие ответы. */
function commitOrBack(next: SaveData, ev?: pilot.Event): boolean {
  const before = save
  if (commit(next, ev)) return true
  if (conflict) return false
  if (!isPersistent()) return true
  save = before
  writeSave(before)
  return false
}

export const redraw = (): void => emit()
export const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))
export const getTick = () => tick
export const getSave = () => save
export const today = (): string => dateOverride ?? minskDateKey()
/** Тестовый режим: время суток по Минску (`&clock=20:00`), вместе с подставленной датой. */
let clock = TEST && /^\d\d:\d\d$/.test(q.get('clock') ?? '') ? (q.get('clock') as string) : '12:00'
/** Точное время: капсуле нужны часы, а не только дата. */
export const nowMs = (): number => (dateOverride ? Date.parse(`${dateOverride}T${clock}:00+03:00`) : Date.now())
/** Сколько ждём на показах (в тестовом режиме быстрее). */
export const speed = TEST ? Math.min(1, Math.max(0.05, Number(q.get('speed') ?? 0.1) || 0.1)) : 1

/** Тестовый режим: `&short=1` — в блоке один подход, в замере короткие наборы; `&plan=find,shift,next,order` — свои задания тренировки. */
export const SHORT = TEST && q.get('short') === '1'
export const PLAN_OVERRIDE: string[] | null = TEST && q.get('plan') ? (q.get('plan') as string).split(',') : null

/** Тестовый режим: `&choice=1` — на каждом повторении в Копилке выбор из 4 вариантов (иначе он выпадает примерно раз в четыре карточки). */
export const FORCE_CHOICE = TEST && q.get('choice') === '1'

/** Пересчитать «сегодня» (после полуночи по Минску): заодно закрыть срок теста и убрать итог, который пора стереть. */
export function refresh(): void {
  if (changedOutside()) conflict = true
  tickPilot()
  emit()
}

export function patch(p: Partial<Omit<SaveData, 'v'>>): void {
  commit({ ...save, ...p })
  emit()
}

/** На этом телефоне ещё ничего не сыграно: только тогда предлагаем вернуть копию. */
export const isFresh = (): boolean => Object.keys(save.days).length === 0 && save.cards.length === 0 && save.training.blocks.length === 0 && save.probes.length === 0 && !save.capsule && !(save.progress && isStarted(save.progress))
export const setBackup = (backup: SaveData['backup']): void => patch({ backup, backupAsked: true })
let copied = false
/** Прогресс прямо сейчас приезжает копией: пройденное в нём сыграно на другом телефоне. */
export const fromCopy = (): boolean => copied
/** Играть дальше с копии. Не сохранилось — всё остаётся как было. */
export function applyCopy(next: SaveData): boolean {
  const ok = commitOrBack(settled(next))
  copied = ok
  try { emit() } finally { copied = false }
  return ok
}
/** Начать с чистого листа: остаются друзья и настройки, прогресса нет. */
export function eraseProgress(): void {
  const { friends, soundOn, hapticOn, remind, seenHowTo } = save
  // про напоминания уже решил — «с чистого листа» их снова не включает
  store({ ...emptySave(), friends, soundOn, hapticOn, remind, backupAsked: true, seenHowTo: { 'remind-done': seenHowTo['remind-done'] === true || remind } })
  emit()
}

// ---------- «Итоги теста» ----------
/** Снять метки теста с текущих попыток: чужому или удалённому тесту они не нужны. */
function unmark(s: SaveData): SaveData {
  const clean = <T extends { pt?: unknown }>(x: T): T => { const { pt: _pt, ...rest } = x; void _pt; return rest as T }
  const t = s.training
  return {
    ...s,
    progress: s.progress && clean(s.progress), old: s.old && clean(s.old), capsule: s.capsule && clean(s.capsule), misses: s.misses.map(clean),
    training: { ...t, session: t.session && clean(t.session), trials: Object.fromEntries(Object.entries(t.trials).map(([k, x]) => [k, clean(x)])) },
  }
}
/** Убрать отчёт и метки и проверить, что в сохранении его правда нет. */
function dropPilot(): void {
  const ok = store({ ...unmark(save), pilot: null })
  undeleted = (isPersistent() && !ok) || pilotStored()
}
function tickPilot(): void {
  if (conflict) return
  if (undeleted) { if (!changedOutside()) dropPilot(); return } // не удалённое в прошлый раз — раньше всего остального
  const p = save.pilot
  if (!p) return
  if (pilot.isExpired(p, today())) { if (!changedOutside()) dropPilot() }
  else if (pilot.settle(p, save.capsule, today()) !== p) commit(save)
}
/** Идёт ли счёт прямо сейчас. */
const counts = (): boolean => { const p = save.pilot; return !!p && pilot.counting(pilot.settle(p, save.capsule, today()), today()) }
/** Согласие. Второе нажатие и другое окно ничего не меняют; false — телефон не сохраняет. Начатое раньше в счёт не идёт. */
export function startPilot(): boolean {
  if (save.pilot) return true
  if (conflict || changedOutside()) { conflict = true; emit(); return false }
  if (undeleted) dropPilot()
  if (undeleted || (isPersistent() && !storageWorks())) return false
  const before = save
  const clean = unmark(save)
  const s = clean.training.session
  const next = { ...clean, training: { ...clean.training, session: s && !isEmptyStart(s) ? { ...s, pt: 0 as const } : s }, pilot: pilot.newPilot(today()) }
  if (!store(next) && isPersistent()) { save = before; writeSave(before); return false }
  emit()
  return true
}
/** «Удалить итог». Получилось ли — `deleteFailed()`. Второе окно записало своё — ничего не трогаем, игра попросит обновить. */
export function deletePilot(): void {
  if (conflict || changedOutside()) conflict = true
  else dropPilot()
  emit()
}
/** Числа на сейчас и номер дня (после конца — 14). */
export function pilotView(): { p: pilot.Pilot; day: number; back: boolean } | null {
  if (!save.pilot) return null
  const p = pilot.settle(save.pilot, save.capsule, today())
  return { p: pilot.viewOf(p, save.capsule, nowMs()), day: p.over ? pilot.PILOT_DAYS : pilot.dayNo(p, p.last), back: pilot.clockBack(p, today()) }
}
/** Событие теста, которое не меняет саму игру (подбор, время в Копилке). Без теста ничего не пишем. */
export function track(ev: pilot.Event): void {
  if (counts()) commit(save, ev)
}

export const getProgress = (): Progress | null => save.progress
/** Новый зачётный вызов: во время теста попытка получает метку. */
export function beginCall(date: string, hadYesterday: boolean): Progress {
  const fresh = startProgress(date, hadYesterday)
  const p: Progress = counts() ? { ...fresh, pt: save.pilot?.calls.started ? 2 : 1 } : fresh
  commit({ ...save, progress: p }, pilot.callStart)
  return p
}
const stopOf = (p: Progress): pilot.Stop => {
  if (!isStarted(p)) return 'start'
  const step = currentStep(p)
  return step === 'capsule' || step === 'blink' || step === 'count' ? step : 'find'
}
/** Ход вызова. `answered` — принят ответ: сегодня играли. `noCapsule` — «Сегодня без капсулы»: пропуск и переход дальше одной записью. */
export function setProgress(p: Progress | null, answered = false, noCapsule = false): void {
  const evs = [
    ...(answered ? [pilot.act] : []),
    ...(answered && p?.pt && p.n === 0 && p.done === 1 ? [pilot.callFirst] : []),
    ...(noCapsule && p?.pt ? [pilot.capsuleNone] : []),
    ...(p?.pt === 1 ? [pilot.callStop(stopOf(p))] : []),
  ]
  commit({ ...save, progress: p }, pilot.both(...evs))
}

/** Недоигранный вызов прошлого дня. Сегодняшнему не мешает: доигрывается отдельно и вне зачёта. */
export function getOld(date = today()): Progress | null {
  const p = save.progress
  if (p && p.date !== date && isStarted(p)) return p
  return save.old
}
/** Записать ход старой попытки: из места сегодняшнего вызова она переезжает в `old`. Начатый вызов другого дня не трогаем. */
export function setOld(old: Progress): void {
  commit({ ...save, old, progress: save.progress?.date === old.date ? null : save.progress })
}
/** Убрать старую попытку этого дня, где бы она ни лежала. Остальные остаются. */
export function dropOld(date: string): void {
  commit({ ...save, old: save.old?.date === date ? null : save.old, progress: save.progress?.date === date ? null : save.progress })
}

/** Запомнить ошибку, которую можно разобрать. Экран не перерисовываем: ответ ещё показывается. */
export function addMiss(m: Omit<Miss, 'id'>): void {
  commit({ ...save, misses: addTo(save.misses, { ...m, id: `${m.date}:${Date.now().toString(36)}:${save.misses.length}` }) })
}
const setMiss = (id: string, p: Partial<Miss>): SaveData => ({ ...save, misses: save.misses.map((m) => (m.id === id ? { ...m, ...p } : m)) })
/** Разбор конкретной ошибки открыт (повторный вход в незаконченный — тот же разбор). */
export function reviewOpened(id: string): void {
  const m = save.misses.find((x) => x.id === id)
  if (m && !m.done && !m.pt && counts()) commit(setMiss(id, { pt: 1 }), pilot.reviewStart)
}
export function reviewed(id: string): void {
  const mine = save.misses.find((x) => x.id === id)?.pt === 1
  commit(setMiss(id, { done: true, ...(mine ? { pt: 2 as const } : {}) }), mine ? pilot.reviewDone : undefined)
  emit()
}

export const getTraining = (): TrainingData => save.training
/** Тренировка пишется после каждого ответа; экран не перерисовываем (ход держит сам экран). */
export function setTraining(t: TrainingData, notify = false, ev?: pilot.Event): void {
  commit({ ...save, training: t }, ev)
  if (notify) emit()
}
/** Принят обычный ответ тренировки. Первый ответ занятия во время теста ставит на нём метку, поэтому запись возвращаем экрану. */
export function trainAnswer(t: TrainingData): TrainingData {
  const s = t.session
  const first = !!s && s.pt === undefined && counts()
  const next = first && s ? { ...t, session: { ...s, pt: 1 as const } } : t
  commit({ ...save, training: next }, first ? pilot.both(pilot.act, pilot.run(s?.format === 'short' ? 'short' : 'full', 'started')) : pilot.act)
  return next
}
/** Принять уровни из подбора (`ids` — по каким заданиям решали). false — телефон не сохранил, ничего не изменилось. */
export function acceptTraining(t: TrainingData, ids: string[]): boolean {
  const taken = ids.filter((id) => t.trials[id])
  const trials = counts() ? { ...t.trials, ...Object.fromEntries(taken.map((id) => [id, { ...(t.trials[id] as Trial), pt: 1 as const }])) } : t.trials
  // Прежние предложения, которые этот подбор заменил или снял, до проверки уже не дойдут.
  const gone = ids.filter((id) => save.training.trials[id]?.pt).length
  return commitOrBack({ ...save, training: { ...t, trials } }, pilot.both(pilot.fitTaken(taken.length), pilot.fitDropped(gone)))
}
export function addProbe(rec: ProbeRecord): void {
  commit({ ...save, probes: [...save.probes, rec] })
  emit()
}

/** Капсула собрана: пишем сразу, она не зависит от того, доиграют ли вызов. Вернувшаяся пара уже внутри, второй раз её не ждём. */
export function createCapsule(day: string, pairs: CapsulePair[]): void {
  if (save.capsule?.day === day) return // второе нажатие «Запомнил»: капсула этого вызова уже есть
  const prev = save.capsule
  const mine = !!save.progress?.pt && counts() // капсулы из вызовов, начатых до теста, не считаем
  const c: Capsule = { ...newCapsule(day, today(), nowMs(), pairs), ...(mine ? { pt: save.pilot?.first ? (2 as const) : (1 as const) } : {}) }
  commit({ ...save, capsule: c, carry: null }, pilot.both(pilot.act, mine ? pilot.capsuleMade(c, prev) : pilot.capsuleGone(prev)))
}
/** Капсула пишется после каждого действия; экран не перерисовываем (ход держит сам экран). Последний ответ сразу закрывает её. */
export function setCapsule(c: Capsule | null): void {
  const more = !!c && c.id === save.capsule?.id && c.answers.length > save.capsule.answers.length
  commit(settled({ ...save, capsule: c }), more && c ? (isDone(c) ? pilot.both(pilot.act, pilot.capsuleDone(c)) : pilot.act) : undefined)
}
export function setForecast(forecast: number | null): void {
  if (save.capsule) setCapsule({ ...save.capsule, forecast })
}
/** Ждёт ли капсула открытия прямо сейчас: тогда главная кнопка экрана — её. */
export function capsuleWaits(): boolean {
  const kind = save.capsule ? statusOf(save.capsule, nowMs()).kind : 'early'
  return kind === 'ready' || kind === 'done'
}
/** Открыть капсулу: время первого открытия запоминается, по нему считаем настоящий перерыв. */
export function openCapsule(): Capsule | null {
  const c = save.capsule
  if (!c) return null
  const kind = statusOf(c, nowMs()).kind
  if (kind === 'early' || kind === 'old') return null
  const o = open(c, nowMs())
  if (o !== c) commit({ ...save, capsule: o }, pilot.act)
  return o
}
/** Открыли «Итог» законченной капсулы: в историю она уже записана, на главном экране больше не нужна. */
export function closeCapsule(c: Capsule): CapsuleDone {
  if (save.capsule?.id === c.id) commit({ ...settled(save), capsule: null })
  return toDone(c, minskDay(c.openedAt ?? nowMs()))
}

/** Копилка: выбранные наборы (можно оба). */
export function setPiggySets(sets: SetId[]): void {
  commit({ ...save, piggy: { ...save.piggy, sets } })
  emit()
}
/** Последний верный выбор из вариантов и карточка до него: нужны, если игрок скажет «Угадал». */
let lastPick: { prev: CardState; day: string } | null = null
/** Экран собран на другой день (наступила полночь): нажатие никуда не пишем, список пересоберётся. */
function dayGone(day: string): boolean {
  if (today() === day) return false
  refresh()
  return true
}
/** Копилка: ответ на плановое повторение. Пишем сразу и один раз: пока срок карточки не пришёл снова, повторный сигнал ничего не меняет. */
export function answerPiggy(id: string, ok: boolean, day: string, mode: AnswerMode = 'self'): void {
  if (dayGone(day)) return
  const prev = save.cards.find((c) => c.id === id)
  if (!prev || prev.due > day) return
  const next = answer(prev, id, prev.set, ok, day, mode)
  const d = doneToday(save.piggy, day)
  lastPick = ok && mode === 'pick' ? { prev, day } : null
  commit({ ...save, cards: save.cards.map((c) => (c.id === id ? next : c)), piggy: { ...save.piggy, day, ...d, revDone: d.revDone + 1, revOk: d.revOk + (ok ? 1 : 0) } }, pilot.act)
  emit()
}
/** Копилка: посмотрел новую карточку. Знакомство бывает один раз, второе нажатие ничего не меняет. */
export function meetPiggy(id: string, set: SetId, day: string): void {
  if (dayGone(day) || save.cards.some((c) => c.id === id)) return
  const d = doneToday(save.piggy, day)
  commit({ ...save, cards: [...save.cards, answer(undefined, id, set, true, day)], piggy: { ...save.piggy, day, ...d, newDone: d.newDone + 1 } }, pilot.act)
  emit()
}

// ---------- Урок: проверка в день знакомства. Карточки, сроки и счётчики дня не трогает ----------
export const getLesson = (): Lesson => lessonOn(save.piggy.lesson, today())
function setLesson(l: Lesson): void { commit({ ...save, piggy: { ...save.piggy, lesson: l } }); emit() }
/** Открыл ответ или варианты: после перезапуска вопрос останется открытым. */
export function lessonOpen(id: string, how: Open, day: string): void {
  if (dayGone(day)) return
  const l = getLesson()
  if (!l.first[id] && l.open?.id !== id) setLesson({ ...l, open: { id, how } })
}
/** Первый ответ не переписываем. Можно только признаться после верного выбора, что угадал. */
export function lessonFirst(id: string, first: First, day: string): void {
  if (dayGone(day)) return
  const l = getLesson()
  if (l.first[id] && !(l.first[id] === 'pick' && first === 'guess')) return
  const { open: _o, ...rest } = l
  void _o
  setLesson({ ...rest, first: { ...l.first, [id]: first } })
}
/** Повтор трудной. Вспомненное однажды обратно в трудные не возвращаем. */
export function lessonAgain(id: string, ok: boolean, day: string): void {
  if (dayGone(day)) return
  const l = getLesson()
  if (isHard(l.first[id]) && l.again[id] !== true && l.again[id] !== ok) setLesson({ ...l, again: { ...l.again, [id]: ok } })
}

/** Копилка: «Угадал» — верный выбор успехом не считаем, но прежнюю коробку оставляем. Второе нажатие ничего не меняет;
 *  счётчик убавляем только в том дне, когда был ответ. */
export function guessPiggy(id: string): void {
  const last = lastPick
  if (!last || last.prev.id !== id) return
  lastPick = null
  const p = save.piggy
  commit({ ...save, cards: save.cards.map((c) => (c.id === id ? guessed(c, last.prev, today()) : c)), piggy: p.day === last.day ? { ...p, revOk: Math.max(0, p.revOk - 1) } : p })
  emit()
}

export const getFriends = (): FriendsData => save.friends
/** Друзья: пишем после каждого изменения; экран перерисовывается, если notify. */
export function setFriends(f: FriendsData, notify = true): void {
  commit({ ...save, friends: f })
  if (notify) emit()
}

/** Тестовый режим: `&net=mock` — поддельный сервер в памяти, `&net=real` — настоящий (на нём проверки не гонять), без параметра — сети нет.
 *  `&chat=<номер>` — как будто игра открыта из чата, `&tgname=<имя>` — имя из Telegram, `&friends=N` — N друзей в поддельном сервере. */
export const NET_MODE: 'mock' | 'real' | 'off' = TEST ? (q.get('net') === 'mock' ? 'mock' : q.get('net') === 'real' ? 'real' : 'off') : 'real'
/** Тестовый режим: `&fit=5` — на каждое задание подбора 5 секунд вместо минуты-двух. */
export const FIT_LIMIT_MS: number | null = TEST && Number(q.get('fit')) > 0 ? Number(q.get('fit')) * 1000 : null
/** Тестовый режим: `&plus=on` — Плюс продаётся, `mine` — куплен навсегда, `month` — последний оплаченный день. */
export const TEST_PLUS = TEST ? q.get('plus') : null
export const TEST_CHAT = TEST ? q.get('chat') : null
export const TEST_OFFLINE = TEST && q.get('offline') === '1'
export const TEST_TGNAME = TEST ? q.get('tgname') : null
export const TEST_FRIENDS = TEST ? Math.max(0, Math.min(4, Number(q.get('friends') ?? 0) || 0)) : 0

/** Записывает итог дня. `repeat` — этот день уже сыгран, второй раз не засчитываем; `unsaved` — телефон не сохранил. */
export function commitDay(rec: DayRecord): 'ok' | 'unsaved' | 'repeat' {
  if (save.days[rec.date]) return 'repeat'
  const mine = save.progress?.date === rec.date ? save.progress.pt : undefined
  const ok = commit({ ...save, days: { ...save.days, [rec.date]: rec }, progress: save.progress?.date === rec.date ? null : save.progress },
    mine ? pilot.both(pilot.callDone, ...(mine === 1 ? [pilot.callStop('done')] : [])) : undefined)
  emit()
  return ok || !isPersistent() ? 'ok' : 'unsaved'
}

/** Прошлый вызов сыгран без зачёта: помним счёт за 60 последних дней. */
export function setPast(date: string, r: TaskResult): void {
  commit({ ...save, past: Object.fromEntries(Object.entries({ ...save.past, [date]: r }).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-60)) })
  emit()
}

export const yesterdayRecord = (date = today()): DayRecord | undefined => save.days[addDays(date, -1)]
export const getStreak = (): StreakInfo => streakInfo(Object.keys(save.days), today(), save.shields)

export function demoDays(end: string, n: number): Record<string, DayRecord> {
  const days: Record<string, DayRecord> = {}
  for (let i = n; i >= 1; i--) {
    const date = addDays(end, -i)
    const g = (base: number, tot: number): TaskResult => ({ total: tot, correct: Math.min(tot, Math.max(0, Math.round(tot * (base + (n - i) * 0.02 + ((i * 7) % 5) * 0.03)))) })
    days[date] = { date, memorized: true, yesterday: g(0.5, 5), tasks: { find: g(0.55, 6), blink: g(0.45, 8), count: g(0.6, 6) }, blinkGen: 2 }
  }
  return days
}

declare global {
  interface Window {
    mindloop?: {
      date(): string
      setDate(d: string): void
      setClock(t: string): void
      setSaved(): void
      save(): SaveData
      reset(): void
      loadDemo(includeToday?: boolean): void
      inject(p: Partial<SaveData>): void
      share: { last: string | null }
      net?: { offline(on: boolean): void; delay(ms: number): void; reset(): void; log: string[] }
      dayShare(d: DayRecord): number | null
      pairQuestion(date: string, i: number): { word: string; options: string[]; answer: string }
    }
  }
}

save = settled(loadSave())
tickPilot()

if (TEST) {
  window.mindloop = {
    date: today,
    setDate(d) { if (isDateKey(d)) { dateOverride = d; refresh() } },
    setClock(t) { clock = t; refresh() },
    /** Записать текущее состояние в хранилище (для проверок перезагрузки). */
    setSaved() { writeSave(save) },
    save: () => JSON.parse(JSON.stringify(save)) as SaveData,
    reset() { save = emptySave(); emit() },
    loadDemo(includeToday = false) {
      const days = demoDays(today(), 12)
      if (includeToday) days[today()] = { date: today(), memorized: true, yesterday: { correct: 4, total: 5 }, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 8, total: 8 }, count: { correct: 3, total: 6 } }, blinkGen: 2 }
      save = { ...save, days }
      emit()
    },
    inject(p) { save = settled({ ...save, ...p }); emit() },
    share: { last: null },
    dayShare,
    pairQuestion,
  }
}
