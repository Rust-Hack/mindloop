import { describe, expect, it } from 'vitest'
import { DEFAULT_DAYS, isTrainingDay, nextTrainingDate, probeStatus, toggleDay, weekCount, whenText } from './schedule'

// 2026-12-07 — понедельник
describe('дни тренировок', () => {
  it('по умолчанию пн, ср, сб', () => {
    expect(DEFAULT_DAYS).toEqual([1, 3, 6])
  })
  it('«сегодня день тренировки» и «следующая — в …»', () => {
    expect(whenText([1, 3, 6], '2026-12-07', false)).toBe('Сегодня день тренировки')
    expect(whenText([1, 3, 6], '2026-12-08', false)).toBe('Следующая — в среду')
    expect(whenText([1, 3, 6], '2026-12-09', false)).toBe('Сегодня день тренировки')
    expect(whenText([1, 3, 6], '2026-12-10', false)).toBe('Следующая — в субботу')
    expect(whenText([1, 3, 6], '2026-12-12', true)).toBe('Сегодня уже занимался. Следующая — в понедельник')
    expect(whenText([], '2026-12-12', false)).toContain('любой день')
  })
  it('день можно переключить нажатием, порядок — с понедельника', () => {
    expect(toggleDay([1, 3, 6], 0)).toEqual([1, 3, 6, 0])
    expect(toggleDay([1, 3, 6], 3)).toEqual([1, 6])
    expect(toggleDay([], 6)).toEqual([6])
  })
  it('следующая дата и день тренировки', () => {
    expect(nextTrainingDate([6], '2026-12-12')).toBe('2026-12-19')
    expect(isTrainingDay([1], '2026-12-07')).toBe(true)
    expect(nextTrainingDate([], '2026-12-07')).toBeNull()
  })
  it('сколько занятий на неделе', () => {
    expect(weekCount(['2026-12-07', '2026-12-09', '2026-12-14'], '2026-12-12')).toBe(2)
  })
})

describe('контрольный замер: срок', () => {
  const p = (date: string) => ({ date, index: 0 })
  it('первый — сразу', () => {
    expect(probeStatus([], '2026-12-07').kind).toBe('first')
  })
  it('следующий — не раньше чем через 28 дней', () => {
    expect(probeStatus([p('2026-12-07')], '2027-01-03').kind).toBe('wait') // 27 дней
    const due = probeStatus([p('2026-12-07')], '2027-01-04') // 28 дней
    expect(due.kind).toBe('due')
    const w = probeStatus([p('2026-12-07')], '2026-12-20')
    expect(w).toEqual({ kind: 'wait', from: '2027-01-04', last: '2026-12-07' })
  })
  it('сроки считаются от последнего замера', () => {
    expect(probeStatus([p('2026-10-01'), p('2026-12-07')], '2026-12-30').kind).toBe('wait')
  })
})
