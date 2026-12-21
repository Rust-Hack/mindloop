import { describe, expect, it } from 'vitest'
import { changeText, describeLevel } from './levels'
import { POOL } from './tasks'

describe('что значит уровень', () => {
  it('подписи из плана', () => {
    expect(describeLevel('count', 15)).toBe('Четыре числа, 5 секунд')
    expect(describeLevel('blink', 8)).toBe('Семь направлений')
    expect(describeLevel('palace', 8)).toBe('Семь мест')
    expect(describeLevel('next', 8)).toBe('Два правила по очереди')
  })
  it('у каждого задания на каждом уровне есть подпись без «undefined» и лишней точки', () => {
    for (const id of POOL) for (let L = 1; L <= 20; L++) expect(describeLevel(id, L), `${id} ${L}`).toMatch(/^[А-ЯЁ][^.]*[^.\s]$/)
  })
  it('перемена называется, только если она есть', () => {
    expect(changeText('count', 6, 15)).toBe('Раньше было три числа. Сейчас — четыре.')
    expect(changeText('next', 14, 20)).toBe('')
    expect(changeText('count', 15, 6)).toBe('')
    for (const id of POOL) for (let L = 1; L < 20; L++) expect(changeText(id, L, L)).toBe('')
  })
})
