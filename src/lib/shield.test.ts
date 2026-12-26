import { describe, expect, it } from 'vitest'
import { pastDates, shieldFor, shieldReady } from './shield'
import { streakInfo } from './score'

const T = '2026-12-29'
describe('щит серии', () => {
  it('прикрывает только вчерашний пропуск после серии от двух дней', () => {
    expect(shieldFor(['2026-12-26', '2026-12-27'], [], T)).toBe('2026-12-28')
    expect(shieldFor(['2026-12-26', '2026-12-27', T], [], T)).toBe('2026-12-28') // сегодня уже сыграл
    expect(shieldFor(['2026-12-27'], [], T)).toBeNull() // серии ещё не было
    expect(shieldFor(['2026-12-25', '2026-12-26'], [], T)).toBeNull() // пропущено два дня
    expect(shieldFor(['2026-12-27', '2026-12-28'], [], T)).toBeNull() // пропуска нет
  })
  it('не чаще раза в неделю', () => {
    const played = ['2026-12-26', '2026-12-27']
    expect(shieldFor(played, ['2026-12-22'], T)).toBeNull()
    expect(shieldFor(played, ['2026-12-21'], T)).toBe('2026-12-28')
    expect(shieldReady([], T)).toBeNull()
    expect(shieldReady(['2026-12-28'], T)).toBe('2027-01-05')
    expect(shieldFor(['2027-01-02', '2027-01-03'], ['2026-12-28'], '2027-01-05')).toBe('2027-01-04') // в обещанный день правда готов
    expect(shieldReady(['2026-12-28'], '2027-01-05')).toBeNull()
  })
  it('серия с щитом не рвётся, но прикрытый день в счёт не идёт', () => {
    const played = ['2026-12-26', '2026-12-27']
    expect(streakInfo(played, T).current).toBe(0)
    expect(streakInfo(played, T, ['2026-12-28'])).toMatchObject({ current: 2, best: 2, broken: null })
    expect(streakInfo([...played, T], T, ['2026-12-28']).current).toBe(3)
    expect(streakInfo(played, '2026-12-30', ['2026-12-28']).current).toBe(0)
    expect(streakInfo([], T, ['2026-12-28']).current).toBe(0)
  })
  it('прошлые вызовы: 30 дней, со вчерашнего', () => {
    expect(pastDates(T)).toHaveLength(30)
    expect([pastDates(T)[0], pastDates(T)[29]]).toEqual(['2026-12-28', '2026-11-29'])
  })
})
