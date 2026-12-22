import { describe, expect, it } from 'vitest'
import { emptyTraining } from './training'
import { resultLine, stepsOf } from './trainResult'
import type { BlockLog, SetRecord } from './trainTypes'

const set = (task: string, level: number, correct: number, total = 10): SetRecord => ({ date: '2026-12-21', task, level, correct, total })
const log = (task: string, correct: number, total: number, from: number, to: number, over: Partial<BlockLog> = {}): BlockLog => ({ task, correct, total, from, to, ...over })
const line = (blocks: SetRecord[], l: BlockLog, harder = false) => resultLine({ ...emptyTraining(), blocks }, l, harder)

describe('итог тренировки по заданиям', () => {
  it('две сложности в одном блоке не складываются в общий процент', () => {
    const blocks = [set('count', 6, 1), set('count', 15, 7), set('count', 6, 10), set('blink', 4, 10), set('blink', 5, 10)]
    expect(line(blocks, log('count', 17, 20, 15, 7, { back: 15 })).text).toBe('Уровень 15 — 7 из 10. На уровне 6 — 10 из 10. Дальше уровень 7.')
    expect(line(blocks, log('blink', 20, 20, 4, 6), true).text).toBe('Все ответы верны. Дальше уровень 6. Попробовать сложнее?')
    expect(line(blocks, log('blink', 20, 20, 4, 6)).text).toBe('Все ответы верны. Дальше уровень 6.')
  })
  it('один и тот же уровень подряд — одной строкой', () => {
    expect(line([set('count', 6, 8), set('count', 6, 9)], log('count', 17, 20, 6, 6))).toEqual({ text: 'Уровень 6 — 17 из 20. Дальше уровень 6.', more: [] })
    expect(stepsOf([set('count', 6, 8), set('count', 7, 5), set('count', 6, 9)]).map((s) => s.level)).toEqual([6, 7, 6])
  })
  it('уровней больше двух — свёрнуто, в строке только «дальше»', () => {
    const r = line([set('find', 4, 10), set('find', 5, 10), set('find', 6, 7), set('find', 5, 9)], log('find', 36, 40, 4, 5))
    expect(r.text).toBe('Дальше уровень 5.')
    expect(r.more).toHaveLength(4)
    expect(line([set('find', 4, 10), set('find', 5, 10), set('find', 6, 10)], log('find', 30, 30, 4, 7)).text).toBe('Все ответы верны. Дальше уровень 7.')
  })
  it('истории подходов нет — строка всё равно понятная', () => {
    expect(line([], log('find', 5, 10, 4, 3)).text).toBe('Дальше уровень 3.')
  })
})
