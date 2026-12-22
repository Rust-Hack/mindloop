import { describe, expect, it } from 'vitest'
import { choiceAllowed, choiceFor, flagEmoji, gapped, loadDeck, backOf } from '../lib/deck'
import { SET_SIZE, makeChoice, type Dir } from '../lib/piggy'
import { CAPITAL_ASK, COUNTRIES, REGION_OF } from './countries'
import { IN_CONTEXT, TWINS, WORDS_EN } from './words-en'

const dups = (xs: string[]) => xs.filter((x, i) => xs.indexOf(x) !== i)

describe('набор «Английские слова»', () => {
  it('около 300 слов; число в SET_SIZE совпадает с данными', () => {
    expect(WORDS_EN.length).toBeGreaterThanOrEqual(290)
    expect(WORDS_EN.length).toBeLessThanOrEqual(330)
    expect(WORDS_EN.length).toBe(SET_SIZE.words)
  })
  it('слова и переводы не повторяются (иначе выбор из 4 нечестный)', () => {
    expect(dups(WORDS_EN.map((w) => w[0]))).toEqual([])
    expect(dups(WORDS_EN.map((w) => w[1]))).toEqual([])
  })
  it('у каждого слова есть перевод, часть речи и пример с этим словом; без пустых и лишних пробелов', () => {
    for (const [en, ru, pos, ex] of WORDS_EN) {
      expect(en, en).toMatch(/^[a-z]+$/)
      expect(ru.trim(), en).toBe(ru)
      expect(ru.length, en).toBeGreaterThan(1)
      expect(ru.split(',').length, en).toBeLessThanOrEqual(2) // 1–2 значения
      expect(ru, en).toMatch(/^[а-яё ,-]+$/)
      expect(['n', 'v', 'adj', 'adv', 'other'], en).toContain(pos)
      expect(ex.length, en).toBeGreaterThan(8)
      expect(ex, en).toMatch(/[.!?]$/)
      expect(ex.toLowerCase(), en).toContain(en.slice(0, Math.max(3, en.length - 2)))
    }
  })
})

describe('смысл слова виден', () => {
  it('у каждого примера есть русский перевод', () => {
    for (const [en, , , ex, ru] of WORDS_EN) { expect(ru, en).toMatch(/^[А-ЯЁ][^a-zA-Z]+[.!?]$/); expect(ru.length, en).toBeGreaterThan(ex.length / 3) }
  })
  it('слова с двумя значениями: в обратную сторону слово спрятано, пропуск ровно один', async () => {
    const d = await loadDeck('words')
    expect(IN_CONTEXT.size).toBeGreaterThan(25)
    for (const en of IN_CONTEXT) {
      const it = d.byId.get(`w:${en}`)!
      expect(it, en).toBeTruthy()
      const g = gapped(it)
      expect(g.split('___').length, `${en}: ${g}`).toBe(2)
      expect(g.toLowerCase(), en).not.toMatch(new RegExp(`\\b${en}`))
    }
  })
  it('story/history, too/also, job/work не попадают друг другу в варианты ни в одну сторону', async () => {
    const d = await loadDeck('words')
    for (const [x, y] of TWINS) for (const [a, b] of [[x, y], [y, x]]) for (const dir of ['fwd', 'rev'] as Dir[]) {
      const it = d.byId.get(`w:${a}`)!, twin = d.byId.get(`w:${b}`)!
      for (let k = 0; k < 200; k++) { const q = choiceFor(it, dir, d.items, `s${k}`); if (!q) break; expect(q.options, `${a} ${dir}`).not.toContain(backOf(twin, dir)) }
    }
  })
})

describe('набор «Страны»', () => {
  it('193 государства — члена ООН; число в SET_SIZE совпадает', () => {
    expect(COUNTRIES.length).toBe(193)
    expect(COUNTRIES.length).toBe(SET_SIZE.countries)
  })
  it('коды, названия и столицы не повторяются; у каждой страны есть столица', () => {
    expect(dups(COUNTRIES.map((c) => c[0]))).toEqual([])
    expect(dups(COUNTRIES.map((c) => c[1]))).toEqual([])
    expect(dups(COUNTRIES.map((c) => c[2]))).toEqual([])
    for (const [iso, name, cap] of COUNTRIES) {
      expect(iso, name).toMatch(/^[a-z]{2}$/)
      expect(name.trim().length, iso).toBeGreaterThan(2)
      expect(cap.trim().length, iso).toBeGreaterThan(2)
      expect(name, iso).toMatch(/^[А-ЯЁа-яё’ —-]+$/)
      expect(cap, iso).toMatch(/^[А-ЯЁа-яё’ ,-]+$/)
    }
  })
  it('страны с несколькими столицами: один город, уточнённый вопрос и пояснение про остальные', () => {
    const by = Object.fromEntries(COUNTRIES.map((c) => [c[0], c]))
    expect(Object.keys(CAPITAL_ASK).sort()).toEqual(['bi', 'bo', 'lk', 'nr', 'sz', 'za'])
    for (const iso of Object.keys(CAPITAL_ASK)) {
      expect(by[iso]?.[2], iso).not.toMatch(/ и |, /)
      expect(by[iso]?.[3], iso).toBeTruthy()
    }
    expect(by.by?.[2]).toBe('Минск')
    // смена столицы и названия в 2026 году
    expect(by.gq?.slice(1, 3)).toEqual(['Экваториальная Гвинея', 'Сьюдад-де-ла-Пас'])
    expect(by.nr?.slice(1, 3)).toEqual(['Наоэро', 'Ярен'])
    expect(COUNTRIES.some((c) => c[2] === 'Малабо')).toBe(false)
  })
  it('эмодзи-флаг строится из кода: Беларусь — две региональные буквы', () => {
    expect([...flagEmoji('by')].map((c) => c.codePointAt(0))).toEqual([0x1f1e7, 0x1f1fe])
  })
})

describe('ленивая загрузка', () => {
  it('колоды собираются из данных: id не повторяются, порядок содержит все карточки', async () => {
    for (const set of ['words', 'countries'] as const) {
      const d = await loadDeck(set)
      expect(d.items.length).toBe(SET_SIZE[set])
      expect(new Set(d.order).size).toBe(d.items.length)
      expect(d.order.every((id) => d.byId.has(id) && id.startsWith(set === 'words' ? 'w:' : 'c:'))).toBe(true)
    }
    expect((await loadDeck('words')).order[0]).not.toBe('w:apple') // слова перемешаны постоянным порядком
    expect((await loadDeck('countries')).order[0]).toBe('c:ru') // страны — известные первыми
  })
})

describe('честный выбор из 4', () => {
  const lens = (xs: string[]) => xs.map((x) => x.length)
  const compound = (t: string) => /, | и /.test(t)
  const regions = new Set(Object.values(REGION_OF))

  it('у каждой страны есть часть света', () => {
    for (const c of COUNTRIES) expect(REGION_OF[c[0]], c[1]).toBeTruthy()
    expect(regions.size).toBe(6)
  })

  it('карточки, где ответ совпадает с вопросом или выдан формой, в выбор не попадают', async () => {
    const d = await loadDeck('countries')
    const by = (iso: string) => d.byId.get(`c:${iso}`)!
    for (const iso of ['dz', 'mc', 'pa', 'sg', 'sm', 'lu', 'tn', 'dj', 'gt', 'kw']) expect(choiceAllowed(by(iso), 'fwd', d.items), iso).toBe(false)
    for (const iso of ['za', 'bo', 'lk', 'sz', 'bi', 'nr']) expect(choiceAllowed(by(iso), 'fwd', d.items), iso).toBe(false)
    expect(choiceAllowed(by('by'), 'fwd', d.items)).toBe(true)
    expect(choiceAllowed(by('fr'), 'rev', d.items)).toBe(true)
  })

  for (const set of ['words', 'countries'] as const) {
    it(`${set}: на всём наборе у верного ответа нет особой длины, формы, части речи или части света`, async () => {
      const d = await loadDeck(set)
      let checked = 0
      for (const dir of ['fwd', 'rev'] as Dir[]) {
        const pool = d.items.map((o) => ({ text: backOf(o, dir), ...(o.group ? { group: o.group } : {}) }))
        const groupOf = new Map(d.items.map((o) => [backOf(o, dir), o.group]))
        for (const it of d.items) {
          if (!choiceAllowed(it, dir, d.items)) continue
          const ans = backOf(it, dir)
          for (const seed of ['a', 'b']) {
            const q = makeChoice(ans, pool, it.group, `${it.id}:${seed}`)
            expect(new Set(q.options).size, it.id).toBe(4)
            expect(q.options[q.correct]).toBe(ans)
            const wrong = q.options.filter((_, k) => k !== q.correct)
            const dl = lens(wrong)
            // длина: верный не самый длинный и не самый короткий с отрывом больше 3 знаков
            expect(ans.length - Math.max(...dl), `${it.id} ${dir}: слишком длинный`).toBeLessThanOrEqual(3)
            expect(Math.min(...dl) - ans.length, `${it.id} ${dir}: слишком короткий`).toBeLessThanOrEqual(3)
            // форма: составной ответ не единственный составной, простой — не единственный простой
            expect(wrong.filter((w) => compound(w) === compound(ans)).length, `${it.id} ${dir}: форма`).toBeGreaterThanOrEqual(1)
            // часть речи / часть света у всех та же, пока в группе хватает карточек
            for (const w of wrong) expect(groupOf.get(w), `${it.id} ${dir}: группа ${w}`).toBe(it.group)
            checked++
          }
        }
      }
      expect(checked).toBeGreaterThan(300)
    })
  }
})

describe('охват выбора из 4', () => {
  it('выбором можно спросить большинство карточек (остальные — самооценкой)', async () => {
    for (const set of ['words', 'countries'] as const) {
      const d = await loadDeck(set)
      for (const dir of ['fwd', 'rev'] as Dir[]) {
        const n = d.items.filter((it) => choiceAllowed(it, dir, d.items)).length
        expect(n / d.items.length).toBeGreaterThan(0.75)
      }
    }
  })
})
