import { describe, expect, it } from 'vitest'
import { countNext, readCount, sourceOf, type CountState } from './count'

const at = (day: string, x: Partial<{ fresh: boolean; n: number; began: boolean; param: string | null; copied: boolean }> = {}) => ({ day, fresh: false, n: 0, began: false, param: null, ...x })
const sent = (s: CountState): CountState => ({ ...s, wait: [] })

describe('безымянные счётчики', () => {
  it('метка источника: из ссылки, от друга, без ссылки, мусор', () => {
    expect(['karaklik', 'YT_profile', 'fabcdef0123', 'learn', null, 'привет', 'a'.repeat(30)].map(sourceOf)).toEqual(['karaklik', 'yt_profile', 'friend', 'learn', 'direct', 'other', 'other'])
  })
  it('новичок: пришёл, начал, прошёл, вернулся на следующий день и через неделю — каждое один раз', () => {
    let s = countNext(null, at('2026-12-29', { fresh: true, param: 'karaklik' }))
    expect(s).toMatchObject({ src: 'karaklik', wait: ['open', 'new'] })
    s = countNext(sent(s), at('2026-12-29', { began: true })); expect(s.wait).toEqual(['start'])
    s = countNext(sent(s), at('2026-12-29', { n: 1 })); expect(s.wait).toEqual(['done'])
    const same = sent(s); expect(countNext(same, at('2026-12-29', { n: 1 }))).toBe(same)
    s = countNext(same, at('2026-12-30', { n: 1, param: 'other_link' })); expect(s).toMatchObject({ src: 'karaklik', wait: ['open', 'next'] })
    s = countNext(sent(s), at('2027-01-07', { n: 2 })); expect(s.wait).toEqual(['open', 'week'])
    s = countNext(sent(s), at('2027-01-08', { n: 3 })); expect(s.wait).toEqual(['open'])
  })
  it('пропустил день — «на следующий день» не считаем; прежний игрок — не новичок', () => {
    const s = sent(countNext(null, at('2026-12-29', { fresh: true })))
    expect(countNext(s, at('2026-12-31')).wait).toEqual(['open'])
    expect(countNext(null, at('2026-12-29', { n: 12 }))).toMatchObject({ first: '', src: 'old', wait: ['open'] })
  })
  it('копия на втором телефоне: вход и новый телефон считаем, прохождение с первого — нет', () => {
    const s = sent(countNext(null, at('2026-12-29', { fresh: true, param: 'bot_mindloop_ig' })))
    const c = countNext(s, at('2026-12-29', { n: 3, copied: true }))
    expect(c).toMatchObject({ src: 'bot_mindloop_ig', seen: ['new', 'start', 'done'], wait: [] })
    expect(countNext(c, at('2026-12-29', { n: 4, began: true }))).toBe(c) // сыграл здесь следующий вызов: первый у него уже был
    expect(countNext(c, at('2026-12-30', { n: 4 })).wait).toEqual(['open', 'next']) // а вот вход на другой день настоящий
  })
  it('в копии вызов начат, но не пройден: начало второй раз не считаем, прохождение здесь — считаем', () => {
    const s = sent(countNext(null, at('2026-12-29', { fresh: true })))
    const c = countNext(s, at('2026-12-29', { began: true, copied: true }))
    expect(c.wait).toEqual([])
    expect(countNext(c, at('2026-12-29', { n: 1 })).wait).toEqual(['done'])
  })
  it('нечитаемая запись — начинаем заново, а не падаем', () => {
    for (const x of [null, '', '{', '[]', '{"first":"вчера"}']) expect(readCount(x)).toBeNull()
  })
})
