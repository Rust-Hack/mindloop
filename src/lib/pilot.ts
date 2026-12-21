// «Итоги теста»: добровольный тест на 14 дней. Только счётчики на этом устройстве: без имён, текстов, картинок, ответов и точного времени.
// Чистые функции: проверяются Vitest. Пишет их state.ts вместе с самим действием — одним сохранением.
// План Mindloop 1.1, раздел 3. Сроки и пороги — Допущение.
import { counts, isDone, minskDay, opensAt, type Capsule } from './capsule'
import { addDays, dayMonth, daysBetween, plural } from './dates'

export const PILOT_DAYS = 14
/** Сколько дней итог лежит после конца теста. */
export const PILOT_KEEP = 7
/** Пауза в Копилке длиннее — новый отрезок; столько же секунд ожидания засчитываем самое большее. */
export const IDLE_MS = 60_000

export type Stop = 'start' | 'find' | 'capsule' | 'blink' | 'count' | 'done'
export interface Runs { started: number; done: number; early: number }
/** Первая капсула теста: номера дней, без дат и содержимого. */
export interface FirstCapsule {
  made: number
  /** День, когда она станет доступной (может быть и после конца теста). */
  due: number
  /** Срок наступил, пока шёл тест. */
  ready?: true
  open?: number
  done?: number
  /** Заменили новой, не закончив. */
  gone?: true
}
export interface Pilot {
  /** День согласия и последняя дата, которую видела игра (часы назад — счёт стоит). */
  start: string
  last: string
  /** Срок вышел: числа больше не меняются. */
  over?: true
  /** Телефон не смог сохранить часть записей. */
  gap?: true
  /** Играл ли в каждый из 14 дней (0 или 1). */
  days: number[]
  calls: { started: number; answered: number; done: number }
  /** До какого места дошёл первый вызов теста. */
  stop?: Stop
  caps: { made: number; none: number; due: number; opened: number; nextDay: number; done: number; built: number; hinted: number; missed: number; asked: number }
  /** Номера дней первой недели, в которые закончил капсулу. */
  week: number[]
  first?: FirstCapsule
  fit: { started: number; done: number; taken: number; dropped: number; low: number; mid: number; high: number; all: number }
  short: Runs
  full: Runs
  review: { started: number; done: number }
  /** Сколько карточек не поместилось в дневной лимит, по дням. */
  later: number[]
  piggy: { secs: number; runs: number }
}

const runs = (): Runs => ({ started: 0, done: 0, early: 0 })
export const newPilot = (today: string): Pilot => ({
  start: today, last: today, days: Array(PILOT_DAYS).fill(0) as number[], calls: { started: 0, answered: 0, done: 0 },
  caps: { made: 0, none: 0, due: 0, opened: 0, nextDay: 0, done: 0, built: 0, hinted: 0, missed: 0, asked: 0 }, week: [],
  fit: { started: 0, done: 0, taken: 0, dropped: 0, low: 0, mid: 0, high: 0, all: 0 }, short: runs(), full: runs(), review: { started: 0, done: 0 },
  later: Array(PILOT_DAYS).fill(0) as number[], piggy: { secs: 0, runs: 0 },
})

// ---------- сроки ----------
/** Номер дня теста: день согласия — первый. */
export const dayNo = (p: Pilot, date: string): number => daysBetween(p.start, date) + 1
export const lastDay = (p: Pilot): string => addDays(p.start, PILOT_DAYS - 1)
export const keepUntil = (p: Pilot): string => addDays(p.start, PILOT_DAYS + PILOT_KEEP - 1)
/** Часы телефона ушли назад: счёт стоит, пока не вернёмся к последней дате. */
export const clockBack = (p: Pilot, today: string): boolean => today < p.last
export const isExpired = (p: Pilot, today: string): boolean => dayNo(p, today) > PILOT_DAYS + PILOT_KEEP
export const counting = (p: Pilot, today: string): boolean => !p.over && !clockBack(p, today) && dayNo(p, today) >= 1 && dayNo(p, today) <= PILOT_DAYS
/** Последний миг теста: полночь после 14-го дня уже не входит. */
const endsAt = (p: Pilot): number => Date.parse(`${addDays(p.start, PILOT_DAYS)}T00:00:00+03:00`) - 1

/** Учесть капсулу, какой она была в момент `at`: стала ли доступной, открыта ли, закончена ли. Меченая капсула учитывается один раз — когда уходит. */
function fold(p: Pilot, c: Capsule | null, at: number, gone = false): Pilot {
  if (!c?.pt) return p
  const time = Math.min(at, endsAt(p))
  const ready = opensAt(c) <= time
  const open = c.openedAt && c.openedAt <= time ? dayNo(p, minskDay(c.openedAt)) : 0
  const done = open && isDone(c) && c.doneAt && c.doneAt <= time ? dayNo(p, minskDay(c.doneAt)) : 0
  const made = dayNo(p, c.madeOn)
  const n = done ? counts(c) : { built: 0, hinted: 0, missed: 0 }
  const caps = {
    ...p.caps, due: p.caps.due + (ready ? 1 : 0), opened: p.caps.opened + (open ? 1 : 0), nextDay: p.caps.nextDay + (open === made + 1 ? 1 : 0), done: p.caps.done + (done ? 1 : 0),
    built: p.caps.built + n.built, hinted: p.caps.hinted + n.hinted, missed: p.caps.missed + n.missed, asked: p.caps.asked + (done ? c.answers.filter((a) => a.hinted).length : 0),
  }
  const week = done >= 1 && done <= 7 && !p.week.includes(done) ? [...p.week, done] : p.week
  const first = c.pt === 1 && p.first ? { ...p.first, ...(ready ? { ready: true as const } : {}), ...(open ? { open } : {}), ...(done ? { done } : {}), ...(gone && !done ? { gone: true as const } : {}) } : p.first
  return { ...p, caps, week, ...(first ? { first } : {}) }
}

/** Границы теста — до любого учитываемого действия: новая дата запоминается, а после 14-го дня числа замирают вместе с капсулой, которая ещё ждёт. */
export function settle(p: Pilot, live: Capsule | null, today: string): Pilot {
  if (p.over || clockBack(p, today)) return p
  if (dayNo(p, today) > PILOT_DAYS) return { ...fold(p, live, endsAt(p)), last: today, over: true }
  return today === p.last ? p : { ...p, last: today }
}
/** Числа для экрана: вместе с капсулой, которая ещё ждёт. В сохранение не пишем. */
export const viewOf = (p: Pilot, live: Capsule | null, now: number): Pilot => (p.over ? p : fold(p, live, now))

// ---------- события ----------
export interface Ctx { day: number; now: number }
export type Event = (p: Pilot, c: Ctx) => Pilot
const setAt = (list: number[], day: number, v: number): number[] => list.map((x, i) => (i === day - 1 ? v : x))
/** Настоящее игровое действие: сегодня был игровой день. */
export const act: Event = (p, { day }) => (p.days[day - 1] ? p : { ...p, days: setAt(p.days, day, 1) })
export const both = (...list: Event[]): Event => (p, c) => list.reduce((x, f) => f(x, c), p)

export const callStart: Event = (p) => ({ ...p, calls: { ...p.calls, started: p.calls.started + 1 }, stop: p.stop ?? 'start' })
export const callFirst: Event = (p) => ({ ...p, calls: { ...p.calls, answered: p.calls.answered + 1 } })
/** Куда дошёл первый вызов (только для него). */
export const callStop = (stop: Stop): Event => (p) => (p.stop === stop ? p : { ...p, stop })
export const callDone: Event = (p) => ({ ...p, calls: { ...p.calls, done: p.calls.done + 1 } })

/** Новая капсула; прошлая, если была меченой, уходит в счёт такой, какой осталась. */
export const capsuleMade = (c: Capsule, prev: Capsule | null): Event => (p, { now }) => {
  const q = fold(p, prev, now, true)
  return { ...q, caps: { ...q.caps, made: q.caps.made + 1 }, ...(q.first ? {} : { first: { made: dayNo(p, c.madeOn), due: dayNo(p, minskDay(opensAt(c))) } }) }
}
/** Новую капсулу собрали вне теста, а меченая ушла. */
export const capsuleGone = (prev: Capsule | null): Event => (p, { now }) => fold(p, prev, now, true)
export const capsuleNone: Event = (p) => ({ ...p, caps: { ...p.caps, none: p.caps.none + 1 } })
export const capsuleDone = (c: Capsule): Event => (p, { now }) => fold(p, c, now)

export const fitStart: Event = (p) => ({ ...p, fit: { ...p.fit, started: p.fit.started + 1 } })
export const fitDone: Event = (p) => ({ ...p, fit: { ...p.fit, done: p.fit.done + 1 } })
export const fitTaken = (n: number): Event => (p) => ({ ...p, fit: { ...p.fit, taken: p.fit.taken + n } })
export const fitDropped = (n: number): Event => (p) => ({ ...p, fit: { ...p.fit, dropped: p.fit.dropped + n } })
/** Первое обычное решение на принятом уровне. Доля — до округления. */
export const fitCheck = (correct: number, total: number): Event => (p) => {
  const k = correct === total ? 'all' : correct / total < 0.8 ? 'low' : correct / total <= 0.9 ? 'mid' : 'high'
  return { ...p, fit: { ...p.fit, [k]: p.fit[k] + 1 } }
}
export const run = (kind: 'short' | 'full', what: keyof Runs): Event => (p) => ({ ...p, [kind]: { ...p[kind], [what]: p[kind][what] + 1 } })
export const reviewStart: Event = (p) => ({ ...p, review: { ...p.review, started: p.review.started + 1 } })
export const reviewDone: Event = (p) => ({ ...p, review: { ...p.review, done: p.review.done + 1 } })
export const queueStart = (later: number): Event => (p, { day }) => ((p.later[day - 1] ?? 0) >= later ? p : { ...p, later: setAt(p.later, day, later) })
export const piggyTime = (ms: number, fresh: boolean): Event => (p) => ({ ...p, piggy: { secs: Math.round((p.piggy.secs + ms / 1000) * 10) / 10, runs: p.piggy.runs + (fresh ? 1 : 0) } })

// ---------- текст ----------
const STOP_AT: Record<Stop, string> = { start: 'остановился до первого ответа', find: 'остановился на местах', capsule: 'остановился на капсуле', blink: 'остановился на вспышках', count: 'остановился на счёте', done: 'закончил' }
/** Что стало с первой капсулой теста: только факты по дням. `day` — сегодняшний день теста (после конца — 14). */
export function firstCapsuleText(p: Pilot, day: number): string {
  const f = p.first
  if (!f) return 'не собирал'
  if (f.open) {
    const when = f.open === f.made + 1 ? 'на следующий день' : 'позже'
    if (!f.done) return `начал ${when}, не закончил`
    return f.done === f.open ? `открыл и закончил ${when}` : `открыл ${when}, закончил ${when === 'позже' ? 'ещё позже' : 'позже'}`
  }
  if (f.gone) return f.ready ? 'была доступна, заменена' : 'заменена до того, как стала доступна'
  if (f.due > PILOT_DAYS) return 'срок за пределами теста'
  if (!f.ready) return 'ещё рано открывать'
  return !p.over && day <= f.made + 1 ? 'пока не открыта' : 'не открыта'
}
/** Была ли первая капсула доступна к концу дня 5: так до конца недели остаётся ещё три даты. */
function byDayFive(p: Pilot, day: number): string {
  const f = p.first
  if (!f) return day <= 5 && !p.over ? 'пока неизвестно' : 'нет'
  if (f.ready) return f.due <= 5 ? 'да' : 'нет'
  return !f.gone && f.due <= 5 && day <= 5 ? 'пока неизвестно' : 'нет'
}
const times = (n: number): string => `${n} ${plural(n, 'раз', 'раза', 'раз')}`
function minutes(secs: number): string {
  const s = Math.round(secs / 10) * 10
  return s < 60 ? `${s} с` : `${Math.floor(s / 60)} мин${s % 60 ? ` ${s % 60} с` : ''}`
}
const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0)

/** Необязательные ответы самого игрока. Живут только в черновике сообщения. */
export interface Extra { self?: 'сам' | 'мне напомнили' | 'не помню'; feel?: 'легко' | 'в самый раз' | 'трудно' | 'по-разному'; again?: 'вызов' | 'капсулу' | 'тренировку' | 'копилку' | 'ничего'; duo?: 'нет' | 'в один день' | 'два раза или больше' | 'не знаю' }
export interface Group { id: 'calls' | 'capsules' | 'train' | 'piggy'; title: string; lines: string[] }

/** Четыре группы чисел: одни и те же на экране и в сообщении. */
export function groups(p: Pilot, day: number, x: Extra = {}): Group[] {
  const { calls, caps, fit } = p
  const pairs = caps.built + caps.hinted + caps.missed
  const first = firstCapsuleText(p, day)
  const checked = fit.low + fit.mid + fit.high + fit.all
  const waiting = Math.max(0, fit.taken - fit.dropped - checked)
  const shares = [fit.low ? `ниже 80% в ${fit.low}` : '', fit.mid ? `80–90% в ${fit.mid}` : '', fit.high ? `выше 90% в ${fit.high}` : '', fit.all ? `все верно в ${fit.all}` : ''].filter(Boolean).join(', ')
  const over = p.later.filter((n) => n > 0).length
  const early = p.short.early + p.full.early
  const trains = [p.short.started ? `короткие ${p.short.done} из ${p.short.started}` : '', p.full.started ? `полные ${p.full.done} из ${p.full.started}` : '', early ? `закончил раньше ${early}` : ''].filter(Boolean).join(', ')
  const list = (...lines: (string | false)[]): string[] => lines.filter((l): l is string => l !== false && l !== '')
  return [
    { id: 'calls', title: 'Вызовы', lines: calls.started === 0 ? ['Вызовы · ещё не было'] : list(`Вызовы · начал ${calls.started}, ответил в ${calls.answered}, закончил ${calls.done}`, `Первый вызов · ${STOP_AT[p.stop ?? 'start']}`) },
    { id: 'capsules', title: 'Капсулы', lines: list(
      `Первая капсула · ${first}${x.self && p.first?.open ? `, ${x.self}` : ''}`,
      `Первая капсула была доступна к концу дня 5 · ${byDayFive(p, day)}`,
      caps.made > 0 && `Капсулы · создал ${caps.made}, срок наступил у ${caps.due}, открыл ${caps.opened}, закончил ${caps.done}`,
      caps.none > 0 && `Выбрал «Сегодня без капсулы» · ${times(caps.none)}`,
      caps.due > 0 && `На следующий день открыл ${caps.nextDay} из ${caps.due} ${plural(caps.due, 'доступной', 'доступных', 'доступных')}`,
      caps.done > 0 && `Завершал капсулы в ${p.week.length} ${p.week.length === 1 ? 'день' : p.week.length > 1 && p.week.length < 5 ? 'разных дня' : 'разных дней'} первой недели`,
      pairs > 0 && `Из ${pairs} ${plural(pairs, 'пары', 'пар', 'пар')} · сам ${caps.built}, с вариантами ${caps.hinted}, не получилось ${caps.missed}`,
      pairs > 0 && `Запросил варианты в ${caps.asked} ${plural(caps.asked, 'паре', 'парах', 'парах')}`,
    ) },
    { id: 'train', title: 'Тренировка', lines: list(
      fit.started === 0 ? 'Подбор не начинал' : `Подбор · начал ${fit.started} ${plural(fit.started, 'задание', 'задания', 'заданий')}, закончил ${fit.done}, принял ${fit.taken}`,
      checked > 0 && `В игре проверил ${checked} · ${shares}`,
      waiting > 0 && `Ждут проверки в игре · ${waiting}`,
      fit.dropped > 0 && `Отменил до проверки · ${fit.dropped}`,
      !!x.feel && checked + waiting > 0 && `По ощущениям · ${x.feel}`,
      trains ? `Тренировки · ${trains}` : 'Тренировок ещё не было',
      p.review.started > 0 && `Разборы · завершил ${p.review.done} из ${p.review.started}`,
    ) },
    { id: 'piggy', title: 'Копилка', lines: p.piggy.runs === 0 ? ['Занятий в Копилке не было'] : list(
      `Копилка · ${p.piggy.runs} ${plural(p.piggy.runs, 'занятие', 'занятия', 'занятий')}, в среднем ${minutes(p.piggy.secs / p.piggy.runs)}`,
      over > 0 && `За лимитом · максимум ${Math.max(...p.later)} ${plural(Math.max(...p.later), 'карточка', 'карточки', 'карточек')}, в ${over} ${plural(over, 'день', 'дня', 'дней')}`,
    ) },
  ]
}

export const daysPlayed = (p: Pilot): number => sum(p.days)
/** Весь текст сообщения. Собирается только из чисел и готовых фраз: содержимое игры сюда не попадает. */
export function message(p: Pilot, day: number, x: Extra = {}): string {
  const d = Math.min(day, PILOT_DAYS)
  const second = d < 2 ? '' : p.days[1] ? ' · день 2 да' : d === 2 && !p.over ? ' · день 2 пока нет' : ' · день 2 нет'
  return [
    p.over ? 'Mindloop 1.1 · Итог за 14 дней' : `Mindloop 1.1 · Промежуточный итог · идёт день ${d} из 14`,
    ...(p.gap ? ['Неполные данные: телефон сохранил не всё'] : []),
    `Играл ${daysPlayed(p)}/${p.over ? PILOT_DAYS : d} ${p.over ? 'дней' : plural(d, 'дня', 'дней', 'дней')} · по неделям ${sum(p.days.slice(0, 7))} и ${sum(p.days.slice(7))}${second}`,
    ...groups(p, d, x).flatMap((g) => g.lines),
    ...(x.again ? [`Хотелось повторить · ${x.again}`] : []),
    ...(x.duo ? [`С одним другом · ${x.duo}`] : []),
  ].join('\n')
}

/** Три строки на первом экране итога. */
export function headLines(p: Pilot, day: number): string[] {
  const d = Math.min(day, PILOT_DAYS)
  const n = daysPlayed(p)
  const first = firstCapsuleText(p, d)
  const f = p.first
  return [
    n === 0 ? 'Пока нет игровых ответов. Можно просто продолжить играть' : `Играл ${n} ${plural(n, 'день', 'дня', 'дней')} из ${p.over ? PILOT_DAYS : d}`,
    p.calls.started === 0 ? 'Вызова ещё не было' : p.stop === 'done' ? 'Первый вызов прошёл до конца' : `Первый вызов: ${STOP_AT[p.stop ?? 'start']}`,
    !f ? 'Капсулу не собирал' : f.open && f.done === f.open ? `Первую капсулу ${first.replace('открыл и закончил', 'открыл и завершил')}` : `Первая капсула: ${first}`,
  ]
}
export const untilText = (key: string): string => `${dayMonth(key)} включительно`
