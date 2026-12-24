import { describe, expect, it } from 'vitest'
import { dayTotal, type DayRecord } from './score'
import { sameLevel, sameLevelText } from './series'

const day = (date: string, correct: number): DayRecord => ({ date, memorized: true, yesterday: null, tasks: { find: { correct, total: 6 }, blink: { correct, total: 8 }, count: { correct, total: 6 } } })

describe('сравнение дней', () => {
  it('понедельник сравниваем с прошлым понедельником, а не с воскресеньем', () => {
    const days = [day('2026-12-07', 3), day('2026-12-13', 1), day('2026-12-14', 5)]
    const c = sameLevel(days, dayTotal, '2026-12-14')
    expect(c).toEqual({ from: { date: '2026-12-07', correct: 9 }, to: { date: '2026-12-14', correct: 15 }, total: 20 })
    expect(sameLevelText(c!)).toBe('В дни одной сложности: 14.12 — 15 из 20, 07.12 — 9 из 20.')
  })
  it('нет дня такой же сложности или с тем же числом ответов — нет и сравнения; о росте по двум дням не говорим', () => {
    expect(sameLevel([day('2026-12-13', 6), day('2026-12-14', 2)], dayTotal, '2026-12-14')).toBeNull()
    const short = { ...day('2026-12-07', 5), tasks: { find: { correct: 5, total: 6 } } }
    expect(sameLevel([short, day('2026-12-14', 3)], dayTotal)).toBeNull()
    expect(sameLevelText(sameLevel([day('2026-12-07', 5), day('2026-12-14', 3)], dayTotal)!)).toBe('В дни одной сложности: 14.12 — 9 из 20, 07.12 — 15 из 20.')
  })
})
