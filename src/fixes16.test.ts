// Поломки, найденные полным разбором 22.12.2026 (версия 1.6): по одной проверке на каждую.
import { describe, expect, it, vi } from 'vitest'
import { genCount, withSwap } from './lib/daily'
import { completeStep, comeBack, recordAnswer, startProgress } from './lib/progress'
import { fitLimit, palaceShow } from './lib/fit'
import { loadSave, resetMemoryForTests, STORAGE_KEY, wasBroken } from './storage'

const days = Array.from({ length: 90 }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10))

describe('вызов дня', () => {
  it('«Счёт»: верный ответ среди вариантов не чаще средний по величине, чем крайний', () => {
    const rank = [0, 0, 0, 0]
    for (const d of days) for (const p of genCount(d).problems) { const k = [...p.options].sort((a, b) => a - b).indexOf(p.answer); rank[k] = (rank[k] as number) + 1 }
    const all = rank.reduce((a, b) => a + b, 0)
    for (const n of rank) { expect(n / all).toBeGreaterThan(0.17); expect(n / all).toBeLessThan(0.33) }
  })
  it('вернулся в начатое задание: раунд, который успел увидеть, заменён; остальные прежние', () => {
    let p = startProgress('2026-12-23', false)
    p = comeBack(recordAnswer(p, true))
    expect(p.redo).toEqual({ n: 0, at: 1, k: 1 })
    expect(comeBack(p).redo?.k).toBe(2) // вышел ещё раз — ещё один запасной
    expect(comeBack(completeStep(p).progress).redo?.k ?? 1).toBe(1)
    const make = (seed: string) => [0, 1, 2].map((i) => `${seed}/${i}`)
    expect(withSwap(make('s'), { at: 1, k: 1 }, make, 's')).toEqual(['s/0', 's~1/1', 's/2'])
    expect(withSwap(make('s'), undefined, make, 's')).toEqual(make('s'))
  })
})

describe('подбор уровня', () => {
  it('«Дворцу» хватает времени на показ, ожидание и ответы на любом уровне', () => {
    for (let s = 1; s <= 20; s++) {
      const b = { id: 'palace', s, fresh: false } as Parameters<typeof fitLimit>[0]
      expect(fitLimit(b, false)).toBeGreaterThan(5 * palaceShow(s) + 60_000)
    }
  })
})

describe('сохранение', () => {
  it('не прочиталось: игра начинается, а старая запись отложена рядом', () => {
    const m = new Map([[STORAGE_KEY, '{обрывок']])
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) })
    resetMemoryForTests()
    expect(loadSave().days).toEqual({})
    expect(m.get(`${STORAGE_KEY}.broken`)).toBe('{обрывок')
    expect(wasBroken()).toBe(true)
    vi.unstubAllGlobals()
  })
})
