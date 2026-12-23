import { describe, expect, it } from 'vitest'
import { NEWS_KEY, hasNews } from './news'
import type { DayRecord } from './score'

const day = {} as DayRecord
describe('«Что нового»', () => {
  it('только тому, кто играл раньше, и один раз', () => {
    expect(hasNews({ days: {}, seenHowTo: {} }, '2026-12-23')).toBe(false)
    expect(hasNews({ days: { '2026-12-23': day }, seenHowTo: {} }, '2026-12-23')).toBe(false)
    expect(hasNews({ days: { '2026-12-20': day }, seenHowTo: {} }, '2026-12-23')).toBe(true)
    expect(hasNews({ days: { '2026-12-20': day }, seenHowTo: { [NEWS_KEY]: true } }, '2026-12-23')).toBe(false)
  })
})
