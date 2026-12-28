import { describe, expect, it } from 'vitest'
import { COUNT_GEN, WARM_FROM, genBlink, genCount, genFind, tensOptions, hashString, minskDateKey, mulberry32, pairQuestion, pairsFor, warmStart, withSwap } from './daily'
import { CONFIG } from '../config'
import { levelForDate } from './difficulty'

describe('набор дня', () => {
  it('день считается по Минску (UTC+3)', () => {
    expect(minskDateKey(new Date('2026-12-01T20:59:59Z'))).toBe('2026-12-01')
    expect(minskDateKey(new Date('2026-12-01T21:00:00Z'))).toBe('2026-12-02')
    expect(minskDateKey(new Date('2026-12-31T21:30:00Z'))).toBe('2027-01-01')
  })

  it('генератор повторяется и даёт числа от 0 до 1', () => {
    const a = mulberry32(42), b = mulberry32(42)
    const xs = Array.from({ length: 50 }, a)
    expect(xs).toEqual(Array.from({ length: 50 }, b))
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true)
    expect(new Set(xs).size).toBe(50)
  })

  it('хэш даты стабилен', () => {
    expect(hashString('2026-12-01')).toBe(hashString('2026-12-01'))
    expect(hashString('2026-12-01')).not.toBe(hashString('2026-12-02'))
  })

  it('набор одной даты одинаков у всех, разных дат — разный', () => {
    const a = '2026-12-01', b = '2026-12-02'
    expect(genFind(a)).toEqual(genFind(a))
    expect(genBlink(a)).toEqual(genBlink(a))
    expect(genCount(a)).toEqual(genCount(a))
    expect(pairsFor(a)).toEqual(pairsFor(a))
    expect(genFind(a)).not.toEqual(genFind(b))
    expect(genBlink(a)).not.toEqual(genBlink(b))
    expect(genCount(a)).not.toEqual(genCount(b))
    expect(pairsFor(a)).not.toEqual(pairsFor(b))
  })

  it('«Найди на месте»: значки в клетках, ответ — клетка со спрошенным значком', () => {
    const s = genFind('2026-12-01')
    expect(s.rounds).toHaveLength(CONFIG.rounds.find)
    for (const r of s.rounds) {
      expect(r.cells).toHaveLength(s.grid * s.grid)
      expect(r.cells[r.answer]).toBe(r.ask)
      expect(r.cells.filter((c) => c === r.ask)).toHaveLength(1)
    }
  })

  it('«Где мигнуло»: направления и отвлекающие не совпадают с целью', () => {
    const s = genBlink('2026-12-01')
    expect(s.dirs).toBeGreaterThan(4) // вторник, уровень 7
    for (const r of s.rounds) {
      expect(r.dir).toBeLessThan(s.dirs)
      expect(r.others.length).toBeGreaterThan(0)
      expect(new Set([r.dir, ...r.others.map((o) => o.dir)]).size).toBe(r.others.length + 1)
      for (const o of r.others) expect([1, 2, 3]).toContain(o.gap) // прорезь сверху — только у цели
    }
  })

  it('«Где мигнуло»: знак и места распределены поровну, а не «почти всегда плюс сверху»', () => {
    const rounds = genBlink('ровно', 10, 4000).rounds
    const plus = rounds.filter((r) => r.sign === 'plus').length
    expect(plus).toBeGreaterThan(1850)
    expect(plus).toBeLessThan(2150)
    for (let k = 0; k < 8; k++) expect(rounds.filter((r) => r.dir === k).length).toBeGreaterThan(400)
  })

  it('«Счёт на лету»: соседние числа не гасят друг друга (27 − 27 + 40)', () => {
    for (let L = 1; L <= 20; L++) for (const p of genCount(`пара${L}`, L, 300).problems) {
      for (let i = 1; i < p.terms.length; i++) {
        const before = i > 1 && p.ops[i - 2] === '−'
        expect(p.terms[i] === p.terms[i - 1] && (p.ops[i - 1] === '−') !== before, `${p.terms} ${p.ops}`).toBe(false)
      }
      expect(p.options).toContain(p.answer)
      expect(p.answer).toBeGreaterThanOrEqual(0)
      expect(p.terms.reduce((a, x, i) => (i === 0 ? x : p.ops[i - 1] === '+' ? a + x : a - x), 0)).toBe(p.answer)
    }
  })

  it('«Счёт на лету»: верный ответ среди четырёх разных вариантов', () => {
    for (const p of genCount('2026-12-01').problems) {
      expect(p.options).toContain(p.answer)
      expect(new Set(p.options).size).toBe(p.options.length)
      expect(p.terms.slice(1).reduce((acc, t, i) => (p.ops[i] === '+' ? acc + t : acc - t), p.terms[0] as number)).toBe(p.answer)
      expect(p.answer).toBeGreaterThanOrEqual(0)
    }
  })

  it('«Вчерашнее»: пары — из даты, значки разные, в вопросе 6 вариантов и верный среди них', () => {
    const pairs = pairsFor('2026-12-01')
    expect(pairs).toHaveLength(CONFIG.pairs)
    expect(new Set(pairs.map((p) => p.glyph)).size).toBe(CONFIG.pairs)
    expect(new Set(pairs.map((p) => p.word)).size).toBe(CONFIG.pairs)
    pairs.forEach((p, i) => {
      const q = pairQuestion('2026-12-01', i)
      expect(q.word).toBe(p.word)
      expect(q.answer).toBe(p.glyph)
      expect(q.options).toHaveLength(CONFIG.options)
      expect(new Set(q.options).size).toBe(CONFIG.options)
      expect(q.options).toContain(p.glyph)
    })
  })

  it('вопросы «завтра» идут по парам «сегодняшней» даты, а не завтрашней', () => {
    expect(pairQuestion('2026-12-01', 0).word).toBe(pairsFor('2026-12-01')[0]?.word)
    expect(pairQuestion('2026-12-02', 0).word).not.toBe(pairsFor('2026-12-01')[0]?.word)
  })
})

describe('сложность по дням недели', () => {
  // 2026-11-30 — понедельник … 2026-12-06 — воскресенье
  const week = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']

  it('понедельник легче всего, воскресенье труднее всего, уровень не падает в течение недели', () => {
    const lv = week.map(levelForDate)
    expect(lv).toEqual([6, 7, 8, 9, 10, 12, 14])
    expect(Math.min(...lv)).toBe(lv[0])
    expect(Math.max(...lv)).toBe(lv[6])
  })

  it('чем труднее день, тем короче показ и вспышка и больше значков, мест и чисел', () => {
    const f = week.map((d) => genFind(d)), b = week.map((d) => genBlink(d)), c = week.map((d) => genCount(d))
    const count = (d: ReturnType<typeof genFind>) => d.rounds[0]?.cells.filter(Boolean).length ?? 0
    expect(f[6]!.showMs).toBeLessThan(f[0]!.showMs)
    expect(count(f[6]!)).toBeGreaterThan(count(f[0]!))
    expect(b[6]!.flashMs).toBeLessThan(b[0]!.flashMs)
    expect(b[6]!.dirs).toBeGreaterThan(b[0]!.dirs)
    expect(b[6]!.rounds[0]!.others.length).toBeGreaterThan(b[0]!.rounds[0]!.others.length)
    const maxTerm = (s: ReturnType<typeof genCount>) => Math.max(...s.problems.flatMap((p) => p.terms))
    expect(maxTerm(c[6]!)).toBeGreaterThan(maxTerm(c[0]!))
  })

  it('плавное начало: первый раунд легче, последний труднее, всего значков за задание столько же', () => {
    for (const d of week) {
      const sizes = (warm: boolean) => genFind(d, undefined, undefined, warm).rounds.map((r) => r.cells.filter(Boolean).length)
      const flat = sizes(false), warm = sizes(true), c = flat[0] as number
      expect(new Set(flat).size).toBe(1)
      expect(warm).toEqual([c - 2, c - 1, c, c + 1, c + 1, c + 1])
      expect(warm.reduce((a, b) => a + b)).toBe(flat.reduce((a, b) => a + b))
      for (const r of genFind(d, undefined, undefined, true).rounds) {
        expect(r.cells[r.answer]).toBe(r.ask)
        expect(r.cells.filter((x) => x === r.ask)).toHaveLength(1)
      }
    }
  })

  it('плавное начало только с 29.12.2026: прежние дни остаются прежними', () => {
    expect([warmStart('2026-12-28'), warmStart(WARM_FROM), warmStart('2027-01-03')]).toEqual([false, true, true])
    expect(genFind('2026-12-28', undefined, undefined, warmStart('2026-12-28'))).toEqual(genFind('2026-12-28'))
  })

  it('вышел во время показа: вместо увиденного раунда другой, но с тем же числом значков', () => {
    const d = '2026-12-29', of = (s: string) => genFind(s, levelForDate(d), undefined, true).rounds
    const was = of(d)
    was.forEach((r, at) => {
      const now = withSwap(was, { at, k: 1 }, of, d)
      expect(now[at]).not.toEqual(r)
      expect(now.map((x) => x.cells.filter(Boolean).length)).toEqual(was.map((x) => x.cells.filter(Boolean).length))
    })
  })

  it('«Счёт на лету»: два действия в будни, варианты ответа рядом с верным', () => {
    for (const d of week.slice(0, 5)) {
      for (const p of genCount(d).problems) {
        expect(p.ops).toHaveLength(2)
        expect(p.options.every((o) => Math.abs(o - p.answer) <= 3)).toBe(true)
      }
    }
  })

  it('день недели считается по дате (Минск), одинаково у всех', () => {
    expect(genFind('2026-12-02')).toEqual(genFind('2026-12-02'))
    expect(levelForDate('2026-12-02')).toBe(levelForDate('2026-12-09'))
  })
})

describe('«Счёт»: варианты для тренировки', () => {
  const same = (o: number[], a: number) => o.filter((x) => x % 10 === a % 10).length

  it('150 000 примеров: примеры прежние, четыре разных ответа, по последней цифре подходят ровно два, место верного — любое', () => {
    const place = [0, 0, 0, 0]
    let bad = 0, old = 0, all = 0
    for (let L = 6; L <= 20; L++) for (let k = 0; k < 1000; k++) {
      const a = genCount(`ml12-${k}`, L, 10), b = genCount(`ml12-${k}`, L, 10, COUNT_GEN)
      b.problems.forEach((p, i) => {
        const q = a.problems[i] as typeof p
        all++
        if (same(q.options, q.answer) === 1) old++
        if (p.answer !== q.answer || p.terms.join() !== q.terms.join() || p.ops.join() !== q.ops.join()) bad++
        if (new Set(p.options).size !== 4 || !p.options.every((o) => Number.isInteger(o) && o >= 0) || same(p.options, p.answer) !== 2) bad++
        const at = p.options.indexOf(p.answer)
        if (at < 0) bad++; else place[at] = (place[at] as number) + 1
      })
      if (a.seconds !== b.seconds) bad++
    }
    expect({ all, old, bad }).toEqual({ all: 150_000, old: 150_000, bad: 0 }) // раньше последняя цифра выдавала ответ всегда
    for (const n of place) expect(n / all).toBeCloseTo(0.25, 1)
  }, 20_000)

  it('края: 0, 9, 10, 99, 100 — два соседних десятка, вторая цифра не дальше трёх', () => {
    for (const a of [0, 1, 8, 9, 10, 11, 90, 99, 100, 128]) for (let s = 0; s < 300; s++) {
      const o = tensOptions(a, mulberry32(s))
      expect(o).toContain(a)
      expect(new Set(o).size).toBe(4)
      expect(Math.min(...o)).toBeGreaterThanOrEqual(0)
      const tens = [...new Set(o.map((x) => Math.floor(x / 10)))], units = [...new Set(o.map((x) => x % 10))]
      expect(tens).toHaveLength(2)
      expect(units).toHaveLength(2)
      expect(Math.abs((tens[0] as number) - (tens[1] as number))).toBe(1)
      const d = Math.abs((units[0] as number) - (units[1] as number))
      expect(d >= 1 && d <= 3).toBe(true)
    }
  })

  it('ниже шестого уровня и в вызове дня всё по-старому', () => {
    for (let L = 1; L <= 5; L++) expect(genCount('x', L, 50, COUNT_GEN)).toEqual(genCount('x', L, 50))
    expect(genCount('2026-12-25')).toEqual(genCount('2026-12-25', levelForDate('2026-12-25'), CONFIG.rounds.count, 1))
  })
})

it('«Счёт» в тренировке: один и тот же пример не идёт два раза подряд; вызов дня прежний', () => {
  const text = (p: { terms: number[]; ops: string[] }) => `${p.terms.join()}|${p.ops.join()}`
  const twins: string[] = []
  let day = 0
  for (const level of [1, 4, 6]) for (let i = 0; i < 1500; i++) {
    const at = (gen: 1 | 2) => genCount(`s${i}`, level, 10, gen).problems.map(text)
    const [a, b] = [at(1), at(2)]
    if (b.some((x, k) => k > 0 && x === b[k - 1])) twins.push(`${level}:${i}`)
    if (a.some((x, k) => k > 0 && x === a[k - 1])) day++
    else expect(b).toEqual(a) // замена касается только повтора
  }
  expect(twins).toEqual([])
  expect(day).toBeGreaterThan(0) // повтор в старом наборе встречается: проверка не пустая
})
