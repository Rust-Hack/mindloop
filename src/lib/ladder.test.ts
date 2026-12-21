import { describe, expect, it } from 'vitest'
import { L_MAX, L_MIN, feed, ladderNote, stepLevel } from './ladder'
import { mulberry32 } from './daily'

describe('лесенка', () => {
  it('больше 90% верных — уровень выше, меньше 80% — ниже, между — тот же', () => {
    expect(stepLevel(5, 1)).toBe(6)
    expect(stepLevel(5, 0.91)).toBe(6)
    expect(stepLevel(5, 0.9)).toBe(5)
    expect(stepLevel(5, 0.8)).toBe(5)
    expect(stepLevel(5, 0.79)).toBe(4)
    expect(stepLevel(5, 0)).toBe(4)
  })
  it('границы 1 и 20 не пробиваются', () => {
    expect(stepLevel(L_MAX, 1)).toBe(L_MAX)
    expect(stepLevel(L_MIN, 0)).toBe(L_MIN)
  })
  it('решает только после 10 попыток; меньшие подходы копятся', () => {
    let s = { level: 5, pending: { c: 0, t: 0 } }
    let r = feed(s, 5, 5)
    expect(r.level).toBe(5)
    expect(r.pending).toEqual({ c: 5, t: 5 })
    s = r
    r = feed(s, 5, 5) // 10 из 10
    expect(r.level).toBe(6)
    expect(r.moved).toBe(1)
    expect(r.pending).toEqual({ c: 0, t: 0 })
    r = feed({ level: 5, pending: { c: 0, t: 0 } }, 6, 10)
    expect(r.level).toBe(4)
    expect(r.moved).toBe(-1)
  })

  // Игрок: чем выше уровень, тем меньше шанс верного ответа; на «своём» уровне 85%.
  const simulate = (skill: number, blocks: number, seed: number, start = 4) => {
    const rnd = mulberry32(seed)
    const odds = (L: number) => 1 / (1 + Math.exp(0.5 * (L - skill) + Math.log(0.15 / 0.85)))
    let s = { level: start, pending: { c: 0, t: 0 } }
    const rows: { level: number; share: number }[] = []
    for (let b = 0; b < blocks; b++) {
      let c = 0
      for (let i = 0; i < 10; i++) if (rnd() < odds(s.level)) c++
      rows.push({ level: s.level, share: c / 10 })
      s = { level: s.level, pending: s.pending }
      const n = feed(s, c, 10)
      s = { level: n.level, pending: n.pending }
    }
    return rows
  }

  it('на симулированном игроке держит долю верных около 85%', () => {
    for (const [skill, seed] of [[8, 1], [12, 2], [15, 3]] as const) {
      const rows = simulate(skill, 4000, seed).slice(300)
      const avg = rows.reduce((a, r) => a + r.share, 0) / rows.length
      expect(avg).toBeGreaterThan(0.8)
      expect(avg).toBeLessThan(0.9)
    }
  })
  it('поднимается к уровню игрока снизу и опускается к нему сверху', () => {
    const up = simulate(14, 200, 5, 2)
    expect(Math.max(...up.map((r) => r.level))).toBeGreaterThanOrEqual(12)
    const down = simulate(6, 200, 6, 18)
    expect(down.at(-1)!.level).toBeLessThan(10)
    expect(Math.min(...down.map((r) => r.level))).toBeLessThanOrEqual(7)
  })

  it('строка для игрока: вверх, вниз с причиной, держим', () => {
    const up = feed({ level: 6, pending: { c: 0, t: 0 } }, 10, 10).decided!
    expect(ladderNote(up)).toBe('10 из 10 — уровень 7 ↑')
    const down = feed({ level: 6, pending: { c: 0, t: 0 } }, 7, 10).decided!
    expect(ladderNote(down)).toBe('7 из 10 — уровень 5 ↓, следующий подход легче')
    expect(ladderNote(feed({ level: 6, pending: { c: 0, t: 0 } }, 9, 10).decided!)).toBe('9 из 10 — держим уровень 6') // правило «больше 90%»
    const hold = feed({ level: 6, pending: { c: 0, t: 0 } }, 8, 10).decided!
    expect(ladderNote(hold)).toBe('8 из 10 — держим уровень 6')
    expect(feed({ level: 6, pending: { c: 0, t: 0 } }, 3, 5).decided).toBeNull() // меньше 10 — решения нет
  })
})
