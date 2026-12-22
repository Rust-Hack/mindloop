import { describe, expect, it, vi } from 'vitest'
import { CAPSULE, answerPair, askHint, carryFrom, clockText, counts, gapText, hintOptions, isDone, makePairs, newCapsule, open, opensAt, partText, passedText, readyForBig, resultLine, statusOf, toDone, type Capsule, type CapsuleDone } from './capsule'
import { CAPSULE_WORDS, STORIES } from './capsule-words'
import { ALL_GLYPHS, colorName, parseGlyph, shapeName } from './glyphs'

const at = (s: string) => Date.parse(`${s}:00+03:00`) // время по Минску
const H = 3_600_000
const pairs3 = [{ word: 'маяк', glyph: 'star-blue' }, { word: 'ключ', glyph: 'circle-green' }, { word: 'мост', glyph: 'diamond-orange' }]
const cap = (madeOn = '2026-12-21', time = '20:00'): Capsule => newCapsule(madeOn, madeOn, at(`${madeOn}T${time}`), pairs3)
const mk = (day: string, over: Partial<Parameters<typeof makePairs>[0]> = {}) => makePairs({ day, size: 3, carry: null, recent: [], seed: 's', ...over })

describe('слова и образы капсулы', () => {
  it('в каждом образе есть слово, форма и цвет его значка; слова не повторяются', () => {
    expect(new Set(STORIES.map((s) => s.word)).size).toBe(STORIES.length)
    expect(new Set([...CAPSULE_WORDS, ...STORIES.map((s) => s.word)]).size).toBe(CAPSULE_WORDS.length + STORIES.length)
    for (const s of STORIES) {
      expect(ALL_GLYPHS).toContain(s.glyph)
      const { shape, color } = parseGlyph(s.glyph)
      const text = s.text.toLowerCase()
      expect(text, s.text).toContain(shapeName(shape).slice(0, 4))
      expect(text, s.text).toContain(colorName(color).slice(0, 3))
      expect(text, s.text).toContain(s.word.slice(0, 3))
    }
  })
})

describe('сборка капсулы', () => {
  it('три пары: первая с образом, слова и значки разные, формы и цвета внутри не повторяются', () => {
    for (let k = 1; k <= 28; k++) {
      const p = mk(`2026-12-${String(k).padStart(2, '0')}`)
      expect(p).toHaveLength(3)
      expect(p[0]?.story).toBeTruthy()
      expect(p.slice(1).every((x) => !x.story)).toBe(true)
      expect(new Set(p.map((x) => x.word)).size).toBe(3)
      expect(new Set(p.map((x) => parseGlyph(x.glyph).shape)).size).toBe(3)
      expect(new Set(p.map((x) => parseGlyph(x.glyph).color)).size).toBe(3)
    }
    expect(mk('2026-12-01', { size: 5 })).toHaveLength(5)
  })
  it('ошибка возвращается той же парой и занимает одно место из трёх', () => {
    const p = mk('2026-12-22', { carry: { word: 'ключ', glyph: 'circle-green' } })
    expect(p).toHaveLength(3)
    expect(p.filter((x) => x.back)).toEqual([{ word: 'ключ', glyph: 'circle-green', back: true }])
    expect(p.filter((x) => x.word === 'ключ')).toHaveLength(1)
  })
  it('недавние слова не берём; если недавние все — не падаем', () => {
    const recent = mk('2026-12-01').map((x) => x.word)
    for (let k = 2; k < 28; k++) expect(mk(`2026-12-${String(k).padStart(2, '0')}`, { recent }).some((x) => recent.includes(x.word))).toBe(false)
    expect(mk('2026-12-02', { recent: [...CAPSULE_WORDS, ...STORIES.map((s) => s.word)] })).toHaveLength(3)
  })
})

describe('когда капсулу можно открыть', () => {
  it('новая дата по Минску и минимум 6 часов: собрал вечером — утром открыта', () => {
    const c = cap('2026-12-21', '20:00')
    expect(statusOf(c, at('2026-12-21T23:30'))).toMatchObject({ kind: 'early' })
    expect(statusOf(c, at('2026-12-22T01:59'))).toMatchObject({ kind: 'early' })
    expect(statusOf(c, at('2026-12-22T02:00'))).toEqual({ kind: 'ready' })
  })
  it('десять минут через полночь — не «завтра»; собрал утром — в тот же день не откроется', () => {
    const late = cap('2026-12-21', '23:55')
    expect(statusOf(late, at('2026-12-22T00:05'))).toEqual({ kind: 'early', from: opensAt(late) })
    // время — по часам телефона, где бы он ни был
    for (const [zone, text] of [['Europe/Minsk', '05:55'], ['UTC', '02:55']] as const) {
      vi.stubEnv('TZ', zone)
      expect(clockText(opensAt(late))).toBe(text)
    }
    vi.unstubAllEnvs()
    expect(statusOf(cap('2026-12-21', '07:00'), at('2026-12-21T20:00'))).toMatchObject({ kind: 'early' })
  })
  it('ждёт неделю, потом устарела; начатую можно доиграть и позже', () => {
    const c = cap()
    expect(statusOf(c, at('2026-12-24T20:00'))).toEqual({ kind: 'ready' })
    expect(statusOf(c, at('2026-12-28T20:00'))).toEqual({ kind: 'ready' })
    expect(statusOf(c, at('2026-12-28T20:01'))).toEqual({ kind: 'old' })
    expect(statusOf(askHint(c), at('2027-01-20T12:00'))).toEqual({ kind: 'ready' })
  })
  it('перерыв называем настоящий', () => {
    expect(gapText(7 * H)).toBe('7 часов')
    expect(gapText(23.9 * H)).toBe('23 часа')
    expect(passedText(24 * H)).toBe('прошёл 1 день')
    expect(passedText(72 * H)).toBe('прошло 3 дня')
    expect(passedText(21 * H)).toBe('прошёл 21 час')
  })
})

describe('ответы', () => {
  it('подсказка: шесть разных значков, среди них верный, и по составу его не угадать; порядок постоянный', () => {
    const c = cap()
    for (let i = 0; i < 3; i++) {
      const o = hintOptions(c, i)
      const { shape, color } = parseGlyph(c.pairs[i]!.glyph)
      expect(new Set(o).size).toBe(6)
      expect(o).toContain(c.pairs[i]!.glyph)
      // полная сетка 3×2 или 2×3: по числу одинаковых форм и цветов верный значок не вычислить
      const shapes = new Set(o.map((g) => parseGlyph(g).shape)), colors = new Set(o.map((g) => parseGlyph(g).color))
      expect(shapes.size * colors.size).toBe(6)
      expect(Math.min(shapes.size, colors.size)).toBe(2)
      expect(shapes.has(shape) && colors.has(color)).toBe(true)
      expect(hintOptions(JSON.parse(JSON.stringify(c)) as Capsule, i)).toEqual(o)
    }
  })
  it('три числа всегда сходятся; первое подтверждение окончательное; подсказка не слетает', () => {
    let c = open(cap(), at('2026-12-22T09:00'))
    c = answerPair(c, 0, 'star-blue')
    expect(answerPair(c, 0, 'star-red')).toBe(c) // второй раз на ту же пару ответить нельзя
    c = askHint(c)
    c = JSON.parse(JSON.stringify(c)) as Capsule // перезапустили игру
    expect(c.hintNow).toBe(true)
    c = answerPair(c, 1, 'circle-green')
    c = answerPair(c, 2, 'diamond-red')
    expect(isDone(c)).toBe(true)
    expect(counts(c)).toEqual({ built: 1, hinted: 1, missed: 1 })
    expect(partText(c.pairs[2]!, 'diamond-red')).toBe('Форма совпала, цвет другой.')
    expect(partText(c.pairs[2]!, 'star-orange')).toBe('Цвет совпал, форма другая.')
    expect(partText(c.pairs[2]!, null)).toBe('')
    expect(carryFrom(c)?.word).toBe('мост') // сначала ошибка, а не пара с подсказкой
    const d = toDone({ ...c, forecast: 2 }, '2026-12-22')
    expect(d).toMatchObject({ hours: 13, size: 3, forecast: 2 })
    expect(d.built + d.hinted + d.missed).toBe(d.size)
  })
  it('строка итога', () => {
    const line = (forecast: number | null, built: number, hinted: number, missed: number) => resultLine({ size: 3, forecast, built, hinted, missed })
    expect(line(2, 2, 1, 0)).toBe('Прогноз был — 2. Ещё одну узнал с подсказкой.')
    expect(line(null, 3, 0, 0)).toBe('')
    expect(line(3, 0, 1, 2)).toBe('Прогноз был — 3. Одну узнал с подсказкой. Две пока не получились.')
    expect(line(0, 2, 0, 1)).toBe('Прогноз был — 0. Одна пока не получилась.')
  })
  it('без ошибок возвращается пара с подсказкой, а если всё собрал — ничего', () => {
    let c = cap()
    c = answerPair(answerPair(answerPair(c, 0, 'star-blue'), 1, 'circle-green'), 2, 'diamond-orange')
    expect(carryFrom(c)).toBeNull()
    let h = answerPair(cap(), 0, 'star-blue')
    h = answerPair(answerPair(askHint(h), 1, 'circle-green'), 2, 'diamond-orange')
    expect(carryFrom(h)?.word).toBe('ключ')
  })
  it('пять пар предлагаем только после трёх удачных капсул подряд', () => {
    const d = (built: number): CapsuleDone => ({ day: 'x', openedOn: 'x', hours: 20, size: 3, forecast: null, built, hinted: 0, missed: 3 - built, words: [] })
    expect(readyForBig([d(3), d(3)])).toBe(false)
    expect(readyForBig([d(1), d(3), d(2), d(3)])).toBe(true)
    expect(readyForBig([d(3), d(3), d(1)])).toBe(false)
    expect(CAPSULE.goodInRow).toBe(3)
  })
})
