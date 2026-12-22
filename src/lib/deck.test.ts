import { beforeEach, describe, expect, it, vi } from 'vitest'

// Файл набора не скачался: ошибку не запоминаем, иначе «Начать ещё раз» никогда не сработает.
let fail = 0
let asked = 0
const words = () => { asked++; if (fail > 0) { fail--; throw new Error('нет сети') } return { WORDS_EN: [['apple', 'яблоко', 'n', 'An apple.', 'Яблоко.'], ['run', 'бежать', 'v', 'I run.', 'Я бегу.']], TWINS: [], POS_OF: {}, IN_CONTEXT: new Set() } }

describe('загрузка набора', () => {
  beforeEach(() => { fail = 0; asked = 0; vi.resetModules(); vi.doMock('../data/words-en', words) })

  it('первая попытка сорвалась — вторая скачивает заново и отдаёт карточки', async () => {
    const { loadDeck } = await import('./deck')
    fail = 1
    await expect(loadDeck('words')).rejects.toThrow()
    const d = await loadDeck('words')
    expect(d.items).toHaveLength(2)
    expect(asked).toBe(2)
  })

  it('два нажатия во время загрузки — один запрос; загруженное не скачиваем снова', async () => {
    const { loadDeck } = await import('./deck')
    const [a, b] = await Promise.all([loadDeck('words'), loadDeck('words')])
    expect(a).toBe(b)
    expect(await loadDeck('words')).toBe(a)
    expect(asked).toBe(1)
  })

  it('сорвался один набор из двух: второй остаётся загруженным', async () => {
    const { loadDeck } = await import('./deck')
    fail = 1
    const both = await Promise.allSettled([loadDeck('words'), loadDeck('countries')])
    expect(both.map((x) => x.status)).toEqual(['rejected', 'fulfilled'])
    const countries = both[1]?.status === 'fulfilled' ? both[1].value : null
    expect(await loadDeck('countries')).toBe(countries)
    expect((await loadDeck('words')).order).toHaveLength(2)
  })
})
