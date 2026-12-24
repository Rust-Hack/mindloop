import { describe, expect, it } from 'vitest'
import { CONFIG } from '../config'
import { addDays, longDate, plural, shortDate, weekStart } from './dates'
import { poseFor, chatText, dayShare, squareFor, streakInfo, streakText, type DayRecord } from './score'
import { commitDay, getSave, yesterdayRecord } from '../state'
import { seriesPoints } from './series'

const day = (date: string, c = [6, 4, 3, 5]): DayRecord => ({
  date,
  memorized: true,
  yesterday: { correct: c[3] as number, total: 5 },
  tasks: { find: { correct: c[0] as number, total: 6 }, blink: { correct: c[1] as number, total: 8 }, count: { correct: c[2] as number, total: 6 } },
})

describe('даты', () => {
  it('сдвиг через границу месяца и года, неделя, подписи', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(weekStart('2026-12-01')).toBe('2026-11-30')
    expect(longDate('2026-12-01')).toBe('1 декабря, вторник')
    expect(shortDate('2026-12-01')).toBe('01.12')
    expect([1, 2, 5, 11, 21].map((n) => plural(n, 'день', 'дня', 'дней'))).toEqual(['день', 'дня', 'дней', 'дней', 'день'])
  })
})

describe('квадраты', () => {
  it('шесть из шести — зелёный, пять из шести (83%) — жёлтый', () => {
    expect(squareFor({ correct: 6, total: 6 })).toBe('green')
    expect(squareFor({ correct: 5, total: 6 })).toBe('yellow')
  })
  it('границы по CONFIG', () => {
    expect(squareFor({ correct: 85, total: 100 })).toBe('green')
    expect(squareFor({ correct: 84, total: 100 })).toBe('yellow')
    expect(squareFor({ correct: 60, total: 100 })).toBe('yellow')
    expect(squareFor({ correct: 59, total: 100 })).toBe('red')
    expect(squareFor(null)).toBe('none')
    expect(squareFor({ correct: 0, total: 0 })).toBe('none')
    expect(CONFIG.green).toBe(0.85)
  })
  it('доля верных за день', () => {
    expect(dayShare(day('2026-12-01', [6, 8, 6, 5]))).toBe(1)
    expect(dayShare({ date: 'x', tasks: {}, yesterday: null, memorized: true })).toBeNull()
  })
  it('«Вчерашнее» в долю дня не входит: день без него и день с провалом в нём сравнимы', () => {
    const withMiss = day('2026-12-02', [6, 8, 6, 0])
    const without: DayRecord = { ...withMiss, yesterday: null }
    expect(dayShare(withMiss)).toBe(1)
    expect(dayShare(without)).toBe(dayShare(withMiss))
  })
})

describe('серия дней', () => {
  const T = '2026-12-10'
  it('растёт, если играл подряд', () => {
    expect(streakInfo(['2026-12-08', '2026-12-09', '2026-12-10'], T)).toMatchObject({ current: 3, playedToday: true, broken: null })
  })
  it('жива, если сегодня ещё не играл, а вчера играл', () => {
    expect(streakInfo(['2026-12-08', '2026-12-09'], T)).toMatchObject({ current: 2, playedToday: false, broken: null })
  })
  it('сбрасывается, если пропущен день, и честно помнит, сколько было', () => {
    const s = streakInfo(['2026-12-05', '2026-12-06', '2026-12-07'], T)
    expect(s.current).toBe(0)
    expect(s.broken).toEqual({ length: 3, endedOn: '2026-12-07' })
    expect(streakText(s)).toBe('Прошлая серия: 3 дня. Сегодня можно начать новую.')
  })
  it('был всего один день — о прошлой серии не говорим', () => {
    expect(streakText(streakInfo(['2026-12-01'], T))).toBe('Серия: начнём сегодня')
  })
  it('после сброса начинается заново с 1, лучшая серия помнится', () => {
    const s = streakInfo(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-10'], T)
    expect(s).toMatchObject({ current: 1, best: 3 })
  })
  it('без игр — пустая серия без «сбросилась»', () => {
    expect(streakInfo([], T)).toMatchObject({ current: 0, best: 0, broken: null })
    expect(streakText(streakInfo([], T))).toBe('Серия: начнём сегодня')
  })
  it('повторное прохождение в тот же день серию не растит', () => {
    // состояние в тестовом режиме не нужно: проверяем записью дня дважды
    expect(commitDay(day('2026-12-10'))).not.toBe('repeat')
    expect(commitDay(day('2026-12-10', [0, 0, 0, 0]))).toBe('repeat')
    expect(Object.keys(getSave().days)).toEqual(['2026-12-10'])
    expect(streakInfo(Object.keys(getSave().days), '2026-12-10').current).toBe(1)
    expect(getSave().days['2026-12-10']?.tasks.find?.correct).toBe(6)
    expect(yesterdayRecord('2026-12-11')?.date).toBe('2026-12-10')
  })
})

describe('текст для чата', () => {
  it('формат: название · дата · квадраты · вчерашнее · серия', () => {
    expect(chatText(day('2026-12-01', [6, 5, 3, 5]), 3)).toBe('Mindloop · 01.12 · 🟩🟨🟥 · вчерашнее 🟩 · серия 3')
  })
  it('первый день (вчерашнего не было): части «вчерашнее» в сообщении нет', () => {
    const d: DayRecord = { ...day('2026-12-01', [6, 8, 6, 0]), yesterday: null }
    expect(chatText(d, 1)).toBe('Mindloop · 01.12 · 🟩🟩🟩 · серия 1')
    expect(chatText(d, 1)).not.toContain('вчерашнее')
    expect(chatText(d, 1)).not.toContain('⬜')
  })
})

describe('график «Мой путь»', () => {
  it('до 14 дней — по дням, больше — по неделям', () => {
    const days = Array.from({ length: 20 }, (_, i) => day(addDays('2026-11-01', i)))
    const few = seriesPoints(days.slice(0, 5), (d) => d.tasks.find)
    expect(few.weekly).toBe(false)
    expect(few.points).toHaveLength(5)
    const many = seriesPoints(days, (d) => d.tasks.find)
    expect(many.weekly).toBe(true)
    expect(many.points.length).toBeLessThan(20)
    expect(many.points.every((p) => p.value >= 0 && p.value <= 100)).toBe(true)
  })
})

describe('поза героя', () => {
  it('от 60% подмигивает, ниже — «ой, почти», без результата — нет', () => {
    expect(poseFor(1)).toBe('wink')
    expect(poseFor(0.6)).toBe('wink')
    expect(poseFor(0.59)).toBe('oops')
    expect(poseFor(0)).toBe('oops')
    expect(poseFor(null)).toBeNull()
  })
})
