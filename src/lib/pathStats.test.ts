import { describe, expect, it } from 'vitest'
import { probePoints, trainStats } from './pathStats'

describe('«Мой путь»: тренировка и замер', () => {
  it('уровень в начале и сейчас, результат последнего занятия', () => {
    const blocks = [
      { date: '2026-12-07', task: 'find', level: 4, correct: 8, total: 10 },
      { date: '2026-12-07', task: 'find', level: 4, correct: 10, total: 10 },
      { date: '2026-12-09', task: 'find', level: 5, correct: 9, total: 10 },
      { date: '2026-12-09', task: 'shift', level: 4, correct: 15, total: 20 },
    ]
    const s = trainStats(blocks, { find: 6, shift: 4 }, ['find', 'blink', 'shift'])
    expect(s.map((x) => x.task)).toEqual(['find', 'shift'])
    expect(s[0]).toMatchObject({ first: 4, now: 6, lastShare: 90, lastDate: '2026-12-09', total: 30 })
    expect(s[1]).toMatchObject({ lastShare: 75 })
  })
  it('точки замера по заданиям в порядке дат', () => {
    const probes = [
      { date: '2027-01-04', index: 1, stop: { acc: 93, rt: 480, hits: 0, misses: 0, falseAlarms: 0, total: 70 }, back: { span: 6, tries: 8 } },
      { date: '2026-12-07', index: 0, stop: { acc: 90, rt: 500, hits: 0, misses: 0, falseAlarms: 0, total: 70 }, back: { span: 5, tries: 7 } },
    ]
    expect(probePoints(probes, 'stop').map((p) => p.value)).toEqual([90, 93])
    expect(probePoints(probes, 'back').map((p) => p.text)).toEqual(['5 цифр', '6 цифр'])
    expect(probePoints(probes, 'rulefind')).toEqual([])
  })
})
