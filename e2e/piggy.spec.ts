import { expect, test, type Page } from '@playwright/test'
import { COUNTRIES } from '../src/data/countries.ts'
import { WORDS_EN } from '../src/data/words-en.ts'
import { open, watchErrors } from './helpers.ts'

const D1 = '2026-12-10'

const openPiggy = async (page: Page) => { await page.getByTestId('piggy-open').click(); await expect(page.getByTestId('piggy-hub')).toBeVisible() }
const front = async (page: Page) => (await page.getByTestId('piggy-front').locator('.ptext').textContent()) ?? ''
const save = (page: Page) => page.evaluate(() => window.mindloop!.save())
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const kindOf = (page: Page) => page.getByTestId('piggy-card').getAttribute('data-kind')

/** «Знакомство»: обе стороны сразу, кнопка «Запомнил»; «Показать» и «Вспомнил» тут нет. */
const intro = async (page: Page) => {
  await expect(page.getByTestId('piggy-card')).toHaveAttribute('data-kind', 'intro')
  await expect(page.getByTestId('piggy-back')).toBeVisible()
  await expect(page.getByTestId('piggy-show')).toHaveCount(0)
  await expect(page.getByTestId('piggy-know')).toHaveCount(0)
  await page.getByTestId('piggy-memo').click()
}

test.describe('Копилка', () => {
  test('главный экран: плитка «Копилка» рядом с «Тренировкой», без выбранного набора; данные наборов не грузятся', async ({ page }) => {
    const errors = watchErrors(page)
    const urls: string[] = []
    page.on('request', (r) => urls.push(r.url()))
    await open(page, D1)
    await expect(page.getByTestId('piggy-card-home')).toBeVisible()
    await expect(page.getByTestId('piggy-home-line')).toHaveText('Выбери набор: слова или страны')
    await expect(page.getByTestId('piggy-home-learned')).toHaveText('Выучено: 0')
    const btn = page.getByTestId('piggy-open')
    await expect(btn).toHaveText('Выбрать набор')
    expect((await btn.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    // «Тренировка» и «Копилка» — две плитки в одном ряду
    const a = (await page.getByTestId('train-card').boundingBox())!
    const b = (await page.getByTestId('piggy-card-home').boundingBox())!
    expect(Math.abs(a.y - b.y)).toBeLessThan(2)
    expect(b.x).toBeGreaterThan(a.x + a.width - 2)
    expect(urls.some((u) => /words-en|countries|Piggy/i.test(u))).toBe(false)
    await openPiggy(page)
    expect(urls.some((u) => /Piggy/i.test(u))).toBe(true)
    expect(urls.some((u) => /words-en|countries/i.test(u))).toBe(false) // сами наборы — только после «Начать»
    expect(errors).toEqual([])
  })

  test('выбрать набор → Знакомство → завтра повторение: Показать → Вспомнил / Не вспомнил', async ({ page }) => {
    test.setTimeout(60_000)
    const errors = watchErrors(page)
    const urls: string[] = []
    page.on('request', (r) => r.resourceType() === 'script' && urls.push(r.url()))
    await open(page, D1)
    await openPiggy(page)
    const start = page.getByTestId('piggy-start')
    await expect(start).toBeDisabled()
    await expect(start).toHaveText('Сначала выбери набор')
    await page.getByTestId('set-words').click()
    await expect(page.getByTestId('set-words')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('piggy-today')).toHaveText('Сегодня ждёт: 4 карточки')
    await expect(page.getByTestId('piggy-first')).toContainText('Сначала вспомни сам, потом посмотри ответ')
    await expect(start).toBeEnabled()
    await start.click()
    await expect(page.getByTestId('piggy-card')).toBeVisible()
    expect(urls.some((u) => /words-en/i.test(u))).toBe(true)
    expect(urls.some((u) => /countries/i.test(u))).toBe(false)

    const ids: string[] = []
    for (let k = 0; k < 4; k++) {
      const card = page.getByTestId('piggy-card')
      await expect(card).toHaveAttribute('data-new', '1')
      await expect(card).toHaveAttribute('data-dir', 'fwd')
      await expect(card.locator('.eyebrow')).toHaveText('Знакомство')
      const en = await front(page)
      const row = WORDS_EN.find((w) => w[0] === en)
      expect(row, `слово ${en} есть в наборе`).toBeTruthy()
      ids.push(`w:${en}`)
      await expect(page.getByTestId('piggy-back').locator('.ptext')).toHaveText(row![1]) // обе стороны сразу
      await expect(page.locator('.pextra')).toContainText(row![3])
      expect((await page.getByTestId('piggy-memo').boundingBox())?.height).toBeGreaterThanOrEqual(44)
      await expect(page.getByTestId('piggy-memo')).toHaveText('Запомнил')
      await page.getByTestId('piggy-memo').click()
    }
    // итог: за день, «завтра вернутся 4»
    await expect(page.getByTestId('piggy-done')).toBeVisible()
    await expect(page.getByTestId('piggy-summary')).toHaveText('Сегодня: 4 карточки')
    await expect(page.getByTestId('piggy-tomorrow')).toHaveText('Завтра вернутся: 4 карточки')
    await expect(page.getByTestId('piggy-learned')).toHaveText('Выучено слов: 0, стран: 0')
    let s = await save(page)
    expect(s.cards).toHaveLength(4)
    expect(s.cards.every((c) => c.box === 1 && c.due === '2026-12-11' && c.seen === 1)).toBe(true) // все новые — коробка 1, завтра
    expect(s.piggy).toMatchObject({ sets: ['words'], day: D1, newDone: 4, revDone: 0 })
    await page.getByRole('button', { name: 'Готово' }).click()
    await expect(page.getByTestId('piggy-today')).toHaveText('На сегодня всё')
    await expect(page.getByTestId('piggy-start')).toBeDisabled()
    await expect(page.getByTestId('piggy-first')).toHaveCount(0)

    // завтра: 4 повторения «наоборот» (перевод → слово) и 4 новых
    await page.evaluate(() => window.mindloop!.setDate('2026-12-11'))
    await expect(page.getByTestId('piggy-counts')).toContainText('Повторений: 4, новых: 4')
    await page.getByTestId('piggy-start').click()
    const missed: string[] = []
    const hit: string[] = []
    for (let k = 0; k < 2; k++) {
      const card = page.getByTestId('piggy-card')
      await expect(card).toHaveAttribute('data-new', '0')
      await expect(card).toHaveAttribute('data-dir', 'rev')
      await expect(card).toHaveAttribute('data-kind', 'self')
      const ru = await front(page)
      const row = WORDS_EN.find((w) => w[1] === ru)!
      await expect(page.getByTestId('piggy-back')).toHaveCount(0) // ответ скрыт, пока не нажал «Показать»
      await page.getByTestId('piggy-show').click()
      await expect(page.getByTestId('piggy-back').locator('.ptext')).toHaveText(row[0])
      const btn = page.getByTestId(k === 0 ? 'piggy-dont' : 'piggy-know')
      expect((await btn.boundingBox())?.height).toBeGreaterThanOrEqual(44)
      ;(k === 0 ? missed : hit).push(`w:${row[0]}`)
      await btn.click()
    }
    s = await save(page)
    expect(s.cards.find((c) => c.id === missed[0])).toMatchObject({ box: 1, due: '2026-12-12', seen: 2 })
    expect(s.cards.find((c) => c.id === hit[0])).toMatchObject({ box: 2, due: '2026-12-14', seen: 2 })
    expect(s.piggy).toMatchObject({ day: '2026-12-11', newDone: 0, revDone: 2, revOk: 1 })
    // выход посреди дня: ответы сохранены, счётчики на месте, номер карточки считается за день
    await page.getByRole('button', { name: 'Выйти' }).click()
    await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
    await expect(page.getByTestId('piggy-counts')).toContainText('Повторений: 2, новых: 4')
    await page.getByTestId('piggy-start').click()
    await expect(page.getByText('Карточка 3 из 8')).toBeVisible()
    await page.getByRole('button', { name: 'Выйти' }).click()
    await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
    // 14-го вернётся и карточка «Вспомнил» (срок — через 3 дня после ответа)
    await page.evaluate(() => window.mindloop!.setDate('2026-12-14'))
    await expect(page.getByTestId('piggy-counts')).toContainText('Повторений: 4')
    expect(errors).toEqual([])
  })

  test('после выхода посреди сессии итог считает весь день, а номер карточки — «3 из 4»', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, D1)
    await page.evaluate(() => window.mindloop!.inject({ piggy: { sets: ['words'], day: '2026-12-10', newDone: 2, revDone: 0, revOk: 0 }, cards: Array.from({ length: 2 }, (_, i) => ({ id: `w:x${i}`, set: 'words', box: 1, due: '2026-12-11', seen: 1, last: '2026-12-10' })) }))
    await openPiggy(page)
    await expect(page.getByTestId('piggy-today')).toHaveText('Сегодня ждёт: 2 карточки')
    await page.getByTestId('piggy-start').click()
    await expect(page.getByText('Карточка 3 из 4')).toBeVisible()
    await intro(page)
    await expect(page.getByText('Карточка 4 из 4')).toBeVisible()
    await intro(page)
    await expect(page.getByTestId('piggy-summary')).toHaveText('Сегодня: 4 карточки')
    await expect(page.getByTestId('piggy-tomorrow')).toHaveText('Завтра вернутся: 4 карточки')
    expect(errors).toEqual([])
  })

  test('главный экран и «Мой путь» показывают Копилку; в «Как это работает» есть строка про повторение с промежутками', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, D1)
    await page.evaluate((d) => window.mindloop!.inject({
      piggy: { sets: ['words', 'countries'], day: '', newDone: 0, revDone: 0, revOk: 0 },
      cards: [
        { id: 'w:apple', set: 'words', box: 5, due: '2027-01-01', seen: 5, last: d },
        { id: 'w:book', set: 'words', box: 1, due: d, seen: 1, last: d },
        { id: 'c:by', set: 'countries', box: 5, due: '2027-01-01', seen: 5, last: d },
        { id: 'c:fr', set: 'countries', box: 5, due: '2027-01-01', seen: 5, last: d },
      ],
    }), D1)
    await expect(page.getByTestId('piggy-home-line')).toHaveText('Ждёт 5 карточек') // 1 повторение + 4 новых
    await expect(page.getByTestId('piggy-home-learned')).toHaveText('Выучено: 3')
    await page.getByRole('button', { name: 'Мой путь' }).click()
    await page.getByTestId('path-more').click()
    const block = page.getByTestId('path-piggy')
    await expect(block).toBeVisible()
    await expect(page.getByTestId('path-learned')).toHaveText('Выучено слов: 1, стран: 2')
    await expect(page.getByTestId('path-boxes').locator('li')).toHaveCount(5)
    await page.getByRole('button', { name: 'Назад' }).click()
    await page.getByRole('button', { name: 'Как это работает' }).click()
    await expect(page.getByText('Повторение с промежутками и вспоминание без подсказки — самый проверенный способ запоминать.')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('оба набора сразу: знакомство идёт по очереди; на другой день повторения выбором из 4 с похожими вариантами', async ({ page }) => {
    test.setTimeout(60_000)
    const errors = watchErrors(page)
    await open(page, D1, '&choice=1')
    await openPiggy(page)
    await page.getByTestId('set-words').click()
    await page.getByTestId('set-countries').click()
    await expect(page.getByTestId('piggy-today')).toHaveText('Сегодня ждёт: 4 карточки')
    await page.getByTestId('piggy-start').click()
    await expect(page.getByTestId('piggy-card')).toBeVisible()
    const firstFront = await front(page)
    expect(WORDS_EN.some((w) => w[0] === firstFront)).toBe(true) // 1-я — слово
    await intro(page)
    // 2-я — страна: на лицевой стороне название (и флаг, если система его рисует), столица — сразу под ней
    await expect(page.getByTestId('piggy-card').locator('.hint').first()).toHaveText('Страна → столица')
    const countryName = await front(page)
    const country = COUNTRIES.find((c) => c[1] === countryName)!
    expect(country).toBeTruthy()
    await expect(page.getByTestId('piggy-back').locator('.ptext')).toHaveText(country[2])
    await intro(page)
    for (let k = 0; k < 2; k++) await intro(page)
    await expect(page.getByTestId('piggy-done')).toBeVisible()
    await page.getByRole('button', { name: 'Готово' }).click()

    // следующий день: 10 повторений (к четырём знакомым добавляем ещё шесть), где можно — выбором из 4
    await page.evaluate((ids) => { const m = window.mindloop!; m.inject({ cards: [...m.save().cards, ...ids.map((id) => ({ id, set: id.startsWith('w:') ? 'words' : 'countries', box: 1, due: '2026-12-11', seen: 1, last: '2026-12-10' }))] }) }, [...WORDS_EN.slice(0, 3).map((w) => `w:${w[0]}`), ...COUNTRIES.slice(20, 23).map((c) => `c:${c[0]}`)])
    await page.evaluate(() => window.mindloop!.setDate('2026-12-11'))
    await page.getByTestId('piggy-start').click()
    let choices = 0
    for (let k = 0; k < 10; k++) {
      const card = page.getByTestId('piggy-card')
      await expect(card).toHaveAttribute('data-new', '0')
      const shown = await front(page)
      if ((await kindOf(page)) !== 'choice') {
        // выбором не спрашиваем, если ответ выдаёт форма: тут обязательно самооценка
        await page.getByTestId('piggy-show').click()
        await page.getByTestId('piggy-know').click()
        continue
      }
      choices++
      const options = page.getByTestId('piggy-options').getByRole('button')
      await expect(options).toHaveCount(4)
      for (const b of await options.all()) expect((await b.boundingBox())?.height).toBeGreaterThanOrEqual(44)
      const ru = WORDS_EN.find((w) => w[1] === shown)
      const cap = COUNTRIES.find((c) => c[2] === shown)
      const right = ru ? ru[0] : cap![1]
      const texts = await options.allTextContents()
      expect(new Set(texts).size).toBe(4)
      expect(texts).toContain(right)
      // ответ не выдаёт форма: длины всех вариантов близки
      for (const t of texts) expect(Math.abs(t.length - right.length)).toBeLessThanOrEqual(3)
      if (cap) expect(shown).not.toBe(right) // «Алжир → Алжир» в выбор не попадает
      const pickRight = k % 2 === 0
      const pick = pickRight ? right : texts.find((t) => t !== right)!
      await options.filter({ hasText: new RegExp(`^${esc(pick)}$`) }).click()
      await expect(page.locator('.popts .opt.good')).toHaveCount(1)
      await expect(page.locator('.popts .opt.bad')).toHaveCount(pickRight ? 0 : 1)
      await page.getByTestId('piggy-next').click()
    }
    expect(choices).toBeGreaterThanOrEqual(5)
    await expect(page.getByTestId('piggy-card')).toHaveAttribute('data-kind', 'intro') // после повторений — новые, знакомство
    const s = await save(page)
    expect(s.cards.filter((c) => c.box === 2).length).toBeGreaterThan(0)
    expect(s.cards.filter((c) => c.box === 1 && c.seen === 2).length).toBeGreaterThan(0)
    expect(errors).toEqual([])
  })

  test('«Алжир → Алжир» и составные столицы в выбор из 4 не попадают, обычные страны — попадают', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, D1, '&choice=1')
    const card = (id: string, seen: number) => ({ id, set: 'countries', box: 2, due: D1, seen, last: '2026-12-07' })
    // seen чётный — «страна → столица», нечётный — «столица → страна»
    await page.evaluate((cs) => window.mindloop!.inject({ piggy: { sets: ['countries'], day: '', newDone: 0, revDone: 0, revOk: 0 }, cards: cs }), [card('c:dz', 2), card('c:za', 2), card('c:mc', 2), card('c:by', 2)])
    await openPiggy(page)
    await page.getByTestId('piggy-start').click()
    const seen: Record<string, string> = {}
    for (let k = 0; k < 4; k++) {
      const name = await front(page)
      seen[name] = (await kindOf(page)) ?? ''
      if (seen[name] === 'choice') {
        await page.getByTestId('piggy-options').getByRole('button').first().click()
        await page.getByTestId('piggy-next').click()
      } else {
        await page.getByTestId('piggy-show').click()
        await page.getByTestId('piggy-know').click()
      }
    }
    expect(seen).toEqual({ 'Алжир': 'self', 'ЮАР': 'self', 'Монако': 'self', 'Беларусь': 'choice' })
    expect(errors).toEqual([])
  })

  test('после перерыва: 30 повторений, остальное честно «до завтра», новых нет; новые сегодня не появятся и после выхода', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, D1)
    const ids = WORDS_EN.slice(0, 35).map((w) => `w:${w[0]}`)
    await page.evaluate(([list]) => window.mindloop!.inject({ piggy: { sets: ['words'], day: '', newDone: 0, revDone: 0, revOk: 0 }, cards: (list as string[]).map((id) => ({ id, set: 'words', box: 2, due: '2026-12-03', seen: 2, last: '2026-11-30' })) }), [ids] as const)
    await openPiggy(page)
    await expect(page.getByTestId('piggy-counts')).toContainText('Повторений: 30. Новых сегодня нет: сначала старые. Ещё 5 оставим до завтра.')
    // знакомый игрок видит кнопку сразу, даже на маленьком телефоне
    await page.setViewportSize({ width: 360, height: 640 })
    await expect(page.getByTestId('piggy-start')).toBeInViewport({ ratio: 1 })
    await expect(page.getByTestId('piggy-repeat')).toHaveCount(0)
    await page.evaluate(() => { const m = window.mindloop!; m.inject({ piggy: { ...m.save().piggy, day: '2026-12-10', revDone: 30 }, cards: m.save().cards.slice(30) }) })
    await expect(page.getByTestId('piggy-counts')).toContainText('Ещё 5 оставим до завтра')
    await expect(page.getByTestId('piggy-start')).toBeDisabled()
    expect(errors).toEqual([])
  })

  test('полночь посреди сессии: каждый ответ — в свой день; смена набора новых сверх четырёх не даёт', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, D1)
    await openPiggy(page)
    await page.getByTestId('set-words').click()
    await page.getByTestId('piggy-start').click()
    await intro(page)
    await page.evaluate(() => window.mindloop!.setDate('2026-12-11'))
    await intro(page)
    await intro(page)
    let s = await save(page)
    expect(s.cards.map((c) => c.due)).toEqual(['2026-12-11', '2026-12-12', '2026-12-12'])
    expect(s.piggy).toMatchObject({ day: '2026-12-11', newDone: 2, revDone: 0 })
    await page.getByRole('button', { name: 'Выйти' }).click()
    await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
    // вчерашняя карточка ждёт повторения; другой набор — и новых всё равно только две из четырёх
    await expect(page.getByTestId('piggy-counts')).toContainText('Повторений: 1, новых: 2')
    await page.getByTestId('set-words').click()
    await page.getByTestId('set-countries').click()
    await expect(page.getByTestId('piggy-counts')).toContainText('Повторений: 0, новых: 2')
    await page.getByTestId('piggy-start').click()
    await intro(page)
    await intro(page)
    await expect(page.getByTestId('piggy-done')).toBeVisible()
    s = await save(page)
    expect(s.piggy).toMatchObject({ day: '2026-12-11', newDone: 4 })
    expect(s.cards).toHaveLength(5)
    expect(errors).toEqual([])
  })

  test('«Только повторение», «Угадал» и трудные слова в итоге; место под новые остаётся', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, D1, '&choice=1')
    const card = (id: string, box: number) => ({ id, set: 'countries', box, due: D1, seen: 2, last: '2026-12-01' })
    await page.evaluate((cs) => window.mindloop!.inject({ piggy: { sets: ['countries'], day: '', newDone: 0, revDone: 0, revOk: 0 }, cards: cs }), [card('c:by', 3), card('c:fr', 2)])
    await openPiggy(page)
    await expect(page.getByTestId('piggy-counts')).toContainText('Повторений: 2, новых: 4')
    await expect(page.getByTestId('piggy-sets-now')).toContainText('Сегодня · Страны')
    await page.getByTestId('piggy-repeat').click()
    await expect(page.getByText('Карточка 1 из 2')).toBeVisible()
    const right = async () => { const name = await front(page); const cap = COUNTRIES.find((c) => c[1] === name)![2]; await page.getByTestId('piggy-options').getByRole('button').filter({ hasText: new RegExp(`^${esc(cap)}$`) }).click(); return name }
    const guessedName = await right()
    expect((await page.getByTestId('piggy-guess').boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await expect(page.getByTestId('piggy-card')).toContainText('Верно. Если угадал — спросим завтра, ступень останется прежней')
    await page.getByTestId('piggy-guess').click() // выбрал верно, но наугад
    await right()
    await page.getByTestId('piggy-next').click()
    await expect(page.getByTestId('piggy-done')).toBeVisible() // новых не показали
    await expect(page.getByTestId('piggy-summary')).toHaveText('Сегодня: 2 карточки, из повторений вспомнил 1 из 2')
    await expect(page.getByTestId('piggy-hard')).toContainText(guessedName)
    await expect(page.getByTestId('piggy-done')).toContainText('Ещё можно сегодня: 4 карточки')
    const s = await save(page)
    const g = COUNTRIES.find((c) => c[1] === guessedName)![0]
    // коробка прежняя, спросим завтра, успеха нет
    const was = guessedName === 'Беларусь' ? 3 : 2
    const got = s.cards.find((c) => c.id === `c:${g}`)
    expect(got).toMatchObject({ box: was, due: '2026-12-11' })
    expect(got).not.toHaveProperty('pick')
    expect(s.piggy.revOk).toBe(1)
    expect(s.cards.find((c) => c.id !== `c:${g}`)).toMatchObject({ pick: 1 })
    expect(errors).toEqual([])
  })

  test('карточка работает и без флагов: на системе без эмодзи-флагов флага нет, ответ показывается', async ({ page }) => {
    await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
    const errors = watchErrors(page)
    await open(page, D1)
    await openPiggy(page)
    await page.getByTestId('set-countries').click()
    await page.getByTestId('piggy-start').click()
    await expect(page.getByTestId('piggy-card')).toBeVisible()
    await expect(page.getByTestId('pflag')).toHaveCount(0)
    expect(await front(page)).toBe('Россия')
    await expect(page.getByTestId('piggy-back').locator('.ptext')).toHaveText('Москва')
    await page.getByTestId('piggy-memo').click()
    expect(errors).toEqual([])
  })

  test('с флагами: на лицевой стороне страна и флаг', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, D1)
    await openPiggy(page)
    await page.getByTestId('set-countries').click()
    await page.getByTestId('piggy-start').click()
    const flagWorks = await page.evaluate(() => !!document.querySelector('[data-testid=pflag]'))
    if (flagWorks) await expect(page.getByTestId('pflag').first()).toHaveText('🇷🇺')
    expect(errors).toEqual([])
  })

  test('старые данные 0.4 (схема 2) открываются: вызов дня, тренировка и замер на месте, Копилка пустая', async ({ page }) => {
    const errors = watchErrors(page)
    const old = {
      v: 1, schema: 2, soundOn: true,
      days: { '2026-12-05': { date: '2026-12-05', memorized: true, yesterday: null, tasks: { find: { correct: 6, total: 6 }, blink: { correct: 7, total: 8 }, count: { correct: 5, total: 6 } } } },
      progress: null, seenHowTo: { find: true },
      training: { levels: { find: 9 }, acc: {}, blocks: [{ date: '2026-12-03', task: 'find', level: 8, correct: 9, total: 10 }], days: [1, 3, 6], session: null, done: ['2026-12-03'], lastPlan: [] },
      cards: [], probes: [{ date: '2026-12-01', index: 0, back: { span: 6, tries: 8 } }],
    }
    await page.addInitScript((o) => { if (!localStorage.getItem('mindloop.v1')) localStorage.setItem('mindloop.v1', JSON.stringify(o)) }, old)
    await page.goto('./')
    await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
    await expect(page.getByTestId('piggy-home-learned')).toHaveText('Выучено: 0')
    await page.getByRole('button', { name: 'Мой путь' }).click()
    await page.getByTestId('path-more').click()
    await expect(page.getByTestId('train-levels')).toContainText('уровень 8 → 9')
    await expect(page.getByTestId('path-probe')).toContainText('6 цифр')
    await page.getByRole('button', { name: 'Назад' }).click()
    await openPiggy(page)
    await page.getByTestId('set-words').click()
    await page.getByRole('button', { name: 'Назад' }).click()
    const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('mindloop.v1') as string))
    expect(raw.schema).toBe(7)
    expect(raw.piggy.sets).toEqual(['words'])
    expect(Object.keys(raw.days)).toEqual(['2026-12-05'])
    expect(raw.training.levels).toEqual({ find: 9 })
    expect(raw.probes).toHaveLength(1)
    expect(errors).toEqual([])
  })
})
