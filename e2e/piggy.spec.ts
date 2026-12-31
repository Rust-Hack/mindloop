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

/** «Знакомство»: обе стороны сразу. */
const intro = async (page: Page) => {
  const card = page.getByTestId('piggy-card')
  await expect(card).toHaveAttribute('data-kind', 'intro')
  await expect(page.getByTestId('piggy-back')).toBeVisible()
  const id = (await card.getAttribute('data-id')) as string
  await page.getByTestId('piggy-memo').click()
  return id
}
const ask = (page: Page) => page.getByTestId('piggy-ask')
/** Верный ответ на вопрос урока (вперёд: слово → перевод, страна → столица). */
const answerOf = (id: string) => (id.startsWith('w:') ? WORDS_EN.find((w) => `w:${w[0]}` === id)![1] : COUNTRIES.find((c) => `c:${c[0]}` === id)![2])
type How = 'self' | 'miss' | 'pick' | 'guess' | 'wrong'
/** Ответить на вопрос без зачёта и дождаться, пока он уйдёт. Возвращает id карточки. */
async function reply(page: Page, how: How) {
  const id = (await ask(page).getAttribute('data-id')) as string
  await expect(page.getByTestId('piggy-back')).toHaveCount(0) // до раскрытия ответа нет и в разметке
  if (how === 'self' || how === 'miss') {
    await page.getByTestId('piggy-show').click()
    await expect(page.getByTestId('piggy-back').locator('.ptext')).toHaveText(answerOf(id))
    await page.getByTestId(how === 'self' ? 'piggy-self' : 'piggy-notyet').click()
    return id
  }
  await page.getByTestId('piggy-variants').click()
  const opts = page.getByTestId('piggy-options').getByRole('button')
  await expect(opts).toHaveCount(4)
  const texts = await opts.allTextContents()
  const right = answerOf(id)
  await opts.nth(how === 'wrong' ? texts.findIndex((t) => t !== right) : texts.indexOf(right)).click()
  await page.getByTestId(how === 'guess' ? 'piggy-guess' : 'piggy-next').click()
  return id
}
const leave = async (page: Page) => { await page.getByRole('button', { name: 'Выйти' }).click(); await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click() }
const met4 = (d: string) => ['w:apple', 'c:ru', 'w:bread', 'c:fr'].map((id) => ({ id, set: id.startsWith('w:') ? 'words' : 'countries', box: 1, due: next(d), seen: 1, last: d }))
const next = (d: string) => new Date(Date.parse(d) + 86_400_000).toISOString().slice(0, 10)

test.describe('Копилка', () => {
  test('главный экран: плитка «Копилка» рядом с «Тренировкой», без выбранного набора; данные наборов не грузятся', async ({ page }) => {
    const errors = watchErrors(page)
    const urls: string[] = []
    page.on('request', (r) => urls.push(r.url()))
    await open(page, D1)
    await expect(page.getByTestId('piggy-card-home')).toBeVisible()
    await expect(page.getByTestId('piggy-home-line')).toHaveText('Английские слова и столицы')
    await expect(page.getByTestId('piggy-home-recalled')).toHaveCount(0)
    const btn = page.getByTestId('piggy-open')
    expect((await btn.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    // плитка целиком — кнопка, справа от «Тренировки» и той же ширины
    const a = (await page.getByTestId('train-card').boundingBox())!
    const b = (await page.getByTestId('piggy-card-home').boundingBox())!
    expect(b.y).toBe(a.y)
    expect(b.x).toBeGreaterThan(a.x + a.width)
    expect(Math.abs(b.width - a.width)).toBeLessThan(1)
    expect(urls.some((u) => /words-en|countries|Piggy/i.test(u))).toBe(false)
    await openPiggy(page)
    expect(urls.some((u) => /Piggy/i.test(u))).toBe(true)
    expect(urls.some((u) => /words-en|countries/i.test(u))).toBe(false) // сами наборы — только после «Начать»
    expect(errors).toEqual([])
  })

  test('первый урок: две карточки → два вопроса → передышка → ещё две; завтра повторение: Показать → Вспомнил / Не вспомнил', async ({ page }) => {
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
    await expect(page.getByTestId('piggy-counts')).toContainText('4 слова. Сначала покажу пару карточек, потом спрошу тебя.')
    await expect(start).toHaveText('Начать урок')
    await expect(start).toBeEnabled()
    await start.click()
    await expect(page.getByTestId('piggy-card')).toBeVisible()
    expect(urls.some((u) => /words-en/i.test(u))).toBe(true)
    expect(urls.some((u) => /countries/i.test(u))).toBe(false)

    for (let pair = 0; pair < 2; pair++) {
      for (let k = 0; k < 2; k++) {
        const card = page.getByTestId('piggy-card')
        await expect(card.locator('.eyebrow')).toHaveText(`Знакомство · ${pair * 2 + k + 1} из 4`)
        const en = await front(page)
        const w = WORDS_EN.find((x) => x[0] === en)!
        await expect(page.getByTestId('piggy-back').locator('.ptext')).toHaveText(w[1])
        await expect(page.getByTestId('piggy-extra')).toContainText(w[3])
        await expect(page.getByTestId('piggy-extra')).toContainText(w[4])
        expect((await page.getByTestId('piggy-memo').boundingBox())?.height).toBeGreaterThanOrEqual(44)
        await expect(page.getByTestId('piggy-memo')).toHaveText(k === 0 ? 'Дальше' : 'Проверить себя')
        await intro(page)
      }
      await expect(ask(page).locator('.eyebrow')).toHaveText(`Вопрос ${pair * 2 + 1} из ${pair * 2 + 2}`)
      await reply(page, 'self')
      await reply(page, 'self')
      if (pair === 0) {
        await expect(page.getByTestId('piggy-pause')).toContainText('2 карточки позади')
        await expect(page.getByTestId('piggy-pause')).toContainText('Без подсказки 2 из 2.')
        await page.getByTestId('piggy-more').click()
      }
    }
    await expect(page.getByTestId('piggy-done')).toBeVisible()
    await expect(page.getByTestId('piggy-lesson-sum')).toHaveText('Новых карточек: 4. Все 4 с первого раза.')
    await expect(page.getByTestId('piggy-summary')).toHaveCount(0) // плановых повторений не было
    await expect(page.getByTestId('piggy-tomorrow')).toHaveText('Завтра попробуй назвать английское слово по переводу.')
    let s = await save(page)
    expect(s.cards).toHaveLength(4)
    expect(s.cards.every((c) => c.box === 1 && c.due === '2026-12-11' && c.seen === 1)).toBe(true)
    expect(s.piggy).toMatchObject({ sets: ['words'], day: D1, newDone: 4, revDone: 0, revOk: 0 })
    await page.getByRole('button', { name: 'Назад' }).click()
    await expect(page.getByTestId('piggy-today')).toHaveText('На сегодня всё')
    await expect(page.getByTestId('piggy-start')).toHaveText('Проверить себя ещё раз')

    // завтра: 4 повторения «наоборот» (перевод → слово) и 4 новых
    await page.evaluate(() => window.mindloop!.setDate('2026-12-11'))
    await expect(page.getByTestId('piggy-counts')).toContainText('Сначала повторим 4, потом посмотрим новые: 4 слова.')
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
    expect(s.cards.find((c) => c.id === missed[0])).toMatchObject({ box: 1, due: '2026-12-12', seen: 2, dir: 'rev', again: true })
    expect(s.cards.find((c) => c.id === hit[0])).toMatchObject({ box: 2, due: '2026-12-14', seen: 2 })
    expect(s.piggy).toMatchObject({ day: '2026-12-11', newDone: 0, revDone: 2, revOk: 1 })
    // выход посреди дня: ответы сохранены, счётчики на месте, номер карточки считается за день
    await page.getByRole('button', { name: 'Выйти' }).click()
    await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
    await expect(page.getByTestId('piggy-counts')).toContainText('Сначала повторим 2, потом посмотрим новые: 4 слова.')
    await page.getByTestId('piggy-start').click()
    await expect(page.getByText('Карточка 3 из 4')).toBeVisible()
    await page.getByRole('button', { name: 'Выйти' }).click()
    await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
    // не вспомнил — завтра тот же вопрос в ту же сторону
    await page.evaluate((id) => { const m = window.mindloop!; m.inject({ cards: m.save().cards.filter((c) => c.id === id) }) }, missed[0])
    await page.evaluate(() => window.mindloop!.setDate('2026-12-12'))
    await page.getByTestId('piggy-start').click()
    await expect(page.getByTestId('piggy-was-hard')).toHaveText('В прошлый раз здесь было трудно.')
    await expect(page.getByTestId('piggy-card')).toHaveAttribute('data-dir', 'rev')
    expect(errors).toEqual([])
  })

  test('четыре исхода: сам, из вариантов, угадал, ошибся; повтор трудных первый результат не меняет', async ({ page }) => {
    test.setTimeout(60_000)
    const errors = watchErrors(page)
    await open(page, D1)
    await openPiggy(page)
    await page.getByTestId('set-words').click()
    await page.getByTestId('piggy-start').click()
    await intro(page); await intro(page)
    await reply(page, 'self')
    await reply(page, 'pick')
    await page.getByTestId('piggy-more').click()
    await intro(page); await intro(page)
    const g = await reply(page, 'guess')
    const w = await reply(page, 'wrong')
    // трудные — ещё раз, без вариантов и не подряд с тем же вопросом
    const seen: string[] = []
    for (let k = 0; k < 2; k++) {
      await expect(ask(page).locator('.eyebrow')).toHaveText('Ещё раз трудное')
      await expect(page.getByTestId('piggy-variants')).toHaveCount(0)
      seen.push(await reply(page, 'self'))
    }
    expect(seen).toEqual([g, w])
    await expect(page.getByTestId('piggy-lesson-sum')).toHaveText('Новых карточек: 4. Без подсказки 1 из 4, с подсказкой ещё 1. Пока не получилось: 2.')
    await expect(page.getByTestId('piggy-second')).toHaveText('Со второй попытки получилось ещё 2.')
    const s = await save(page)
    expect(s.piggy).toMatchObject({ newDone: 4, revDone: 0, revOk: 0 })
    for (const c of s.cards) expect(Object.keys(c).sort()).toEqual(['box', 'due', 'id', 'last', 'seen', 'set'])
    await page.getByTestId('piggy-repeat-all').click()
    await expect(page.getByTestId('piggy-practice')).toBeVisible()
    for (let k = 0; k < 4; k++) await reply(page, 'miss')
    await expect(page.getByTestId('piggy-practice-done')).toContainText('Без подсказки 0 из 4')
    expect((await save(page)).cards).toEqual(s.cards)
    expect(errors).toEqual([])
  })

  test('возврат из прошлой версии: четыре карточки на сегодня уже показаны — их можно проверить, сроки те же', async ({ page }) => {
    test.setTimeout(60_000)
    const errors = watchErrors(page)
    await open(page, D1)
    await page.evaluate((cs) => window.mindloop!.inject({ piggy: { sets: ['words', 'countries'], day: '2026-12-10', newDone: 4, revDone: 0, revOk: 0 }, cards: cs }), met4(D1))
    const before = await save(page)
    await openPiggy(page)
    await expect(page.getByTestId('piggy-start')).toHaveText('Проверить себя · 4')
    await page.getByTestId('piggy-start').click()
    await reply(page, 'self')
    await leave(page)
    await expect(page.getByTestId('piggy-start')).toHaveText('Продолжить проверку · осталось 3')
    await page.getByRole('button', { name: 'Назад' }).click()
    await expect(page.getByTestId('piggy-home-line')).toHaveText('Осталось 3 вопроса')
    await page.getByTestId('piggy-open').click()
    await page.getByTestId('piggy-start').click()
    for (let k = 0; k < 3; k++) await reply(page, 'self')
    await expect(page.getByTestId('piggy-lesson-sum')).toContainText('Все 4 с первого раза.')
    await expect(page.getByTestId('piggy-tomorrow')).toHaveText('Завтра попробуй назвать английское слово по переводу и страну по столице.')
    await page.getByTestId('piggy-repeat-all').click()
    for (let round = 0; round < 5; round++) {
      for (let k = 0; k < 4; k++) await reply(page, round % 2 ? 'miss' : 'self')
      if (round < 4) await page.getByTestId('piggy-again').click()
    }
    const after = await save(page)
    expect(after.cards).toEqual(before.cards)
    expect({ ...after.piggy, lesson: undefined }).toEqual({ ...before.piggy, lesson: undefined })
    await page.evaluate(() => window.mindloop!.setDate('2026-12-11'))
    await expect(page.getByTestId('piggy-counts')).toContainText('Сначала повторим 4')
    expect(errors).toEqual([])
  })

  test('перезапуск посреди вопроса: подсказка остаётся открытой, ответ не теряется и не пишется дважды', async ({ page }) => {
    const errors = watchErrors(page)
    const today = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10) // дата Минска
    const old = { v: 1, schema: 7, days: {}, progress: null, piggy: { sets: ['words', 'countries'], day: today, newDone: 4, revDone: 0, revOk: 0 }, cards: met4(today) }
    await page.addInitScript((o) => { if (!localStorage.getItem('mindloop.v1')) localStorage.setItem('mindloop.v1', JSON.stringify(o)) }, old)
    const raw = () => page.evaluate(() => JSON.parse(localStorage.getItem('mindloop.v1') as string))
    await page.goto('./')
    await openPiggy(page)
    await page.getByTestId('piggy-start').click()
    await page.getByTestId('piggy-show').click()
    await page.reload()
    await openPiggy(page)
    await expect(page.getByTestId('piggy-start')).toHaveText('Продолжить проверку · осталось 4')
    await page.getByTestId('piggy-start').click()
    await expect(ask(page)).toHaveAttribute('data-how', 'shown')
    await expect(page.getByTestId('piggy-variants')).toHaveCount(0)
    // два быстрых нажатия — один ответ, следующий вопрос не проскочил
    await page.getByTestId('piggy-self').evaluate((b: HTMLElement) => { b.click(); b.click() })
    expect(Object.keys((await raw()).piggy.lesson.first)).toHaveLength(1)
    await expect(ask(page).locator('.eyebrow')).toHaveText('Вопрос 2 из 4')
    await page.reload()
    await expect(page.getByTestId('piggy-home-line')).toHaveText('Осталось 3 вопроса')
    const now = await raw()
    expect(now.cards).toEqual(old.cards)
    expect(now.piggy).toMatchObject(old.piggy)
    expect(errors).toEqual([])
  })

  test('телефон не сохраняет: честно говорим, урок при этом идёт дальше', async ({ page }) => {
    await page.goto('./')
    await page.getByRole('button', { name: 'Сначала осмотреться' }).click()
    await openPiggy(page)
    await page.getByTestId('set-words').click()
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('нет места') } })
    await page.getByTestId('piggy-start').click()
    await intro(page)
    await expect(page.getByRole('alert')).toHaveText('Сейчас прогресс сохранится только до закрытия игры.')
    await intro(page)
    await expect(ask(page)).toBeVisible()
  })

  test('выход после каждой карточки: всё равно два слова и две страны; двойное нажатие — одно знакомство', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, D1)
    await openPiggy(page)
    await page.getByTestId('set-words').click()
    await page.getByTestId('set-countries').click()
    await expect(page.getByTestId('piggy-counts')).toContainText('2 слова и 2 страны.')
    const got: string[] = []
    for (let k = 0; k < 4; k++) {
      await page.getByTestId('piggy-start').click()
      while ((await page.locator('[data-testid=piggy-ask], [data-testid=piggy-card], [data-testid=piggy-pause]').first().getAttribute('data-testid')) !== 'piggy-card') {
        if (await page.getByTestId('piggy-pause').isVisible()) await page.getByTestId('piggy-more').click()
        else await reply(page, 'self')
      }
      got.push((await page.getByTestId('piggy-card').getAttribute('data-id')) as string)
      await page.getByTestId('piggy-memo').evaluate((b: HTMLElement) => { b.click(); b.click() })
      expect((await save(page)).cards).toHaveLength(k + 1)
      await leave(page)
    }
    expect(got.map((id) => id[0])).toEqual(['w', 'c', 'w', 'c'])
    expect((await save(page)).piggy.newDone).toBe(4)
    expect(errors).toEqual([])
  })

  test('одна новая карточка; все новые ушли другому набору', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, D1)
    await page.evaluate((cs) => window.mindloop!.inject({ piggy: { sets: ['words'], day: '2026-12-10', newDone: 3, revDone: 0, revOk: 0 }, cards: cs }), met4(D1).filter((c) => c.set === 'words').slice(0, 1).map((c) => ({ ...c, last: '2026-12-09', seen: 2 })))
    await openPiggy(page)
    await expect(page.getByTestId('piggy-counts')).toContainText('1 слово. Сначала посмотри, потом попробуй ответить без подсказки.')
    await page.getByTestId('piggy-start').click()
    await intro(page)
    await reply(page, 'miss')
    // другой карточки для разминки нет: сразу не переспрашиваем
    await expect(page.getByTestId('piggy-lesson-sum')).toHaveText('Новых карточек: 1. Давай попробуем ещё раз.')
    await expect(page.getByTestId('piggy-retry')).toHaveText('Повторить трудные')
    await page.getByRole('button', { name: 'Назад' }).click()
    await page.getByTestId('set-words').click()
    await page.getByTestId('set-countries').click()
    await expect(page.getByTestId('piggy-other')).toHaveText('Все новые карточки на сегодня были со словами. Страны начнутся завтра, если останется место после повторений.')
    await page.getByTestId('piggy-check-other').click()
    expect((await reply(page, 'self')).startsWith('w:')).toBe(true)
    expect((await save(page)).piggy.sets).toEqual(['countries'])
    expect(errors).toEqual([])
  })

  test('ссылка learn открывает «Копилку» один раз; системная «Назад»: окно выхода → «Копилка» → главная', async ({ page }) => {
    const errors = watchErrors(page)
    // Telegram подменяем: скрипт с их сайта в проверках не грузим
    await page.route('**/telegram-web-app.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: `
      const cbs = []; window.__back = { shown: false, press: () => cbs.slice().forEach((f) => f()) }
      window.Telegram = { WebApp: { initData: 'x', initDataUnsafe: { start_param: 'learn' }, platform: 'ios', version: '8.0', colorScheme: 'light', themeParams: {}, isVersionAtLeast: () => true, ready() {}, expand() {}, onEvent() {}, offEvent() {},
        BackButton: { show() { window.__back.shown = true }, hide() { window.__back.shown = false }, onClick(f) { cbs.push(f) }, offClick(f) { cbs.splice(cbs.indexOf(f), 1) } } } }` }))
    // Игра здесь не в тестовом режиме: без подмены она отправила бы свои счётчики в настоящую базу
    await page.route('**/*supabase.co/**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: r.request().url().includes('/rpc/') ? '"ok"' : '{"status":"bad"}' }))
    await page.goto('./?tgWebAppStartParam=learn#tgWebAppData=x&tgWebAppPlatform=ios&tgWebAppVersion=8.0&tgWebAppStartParam=learn')
    await expect(page.getByTestId('piggy-hub')).toBeVisible()
    const shown = () => page.evaluate(() => (window as unknown as { __back: { shown: boolean } }).__back.shown)
    const press = () => page.evaluate(() => (window as unknown as { __back: { press(): void } }).__back.press())
    await expect.poll(shown).toBe(true)
    await page.getByTestId('set-words').click()
    await page.getByTestId('piggy-start').click()
    await expect(page.getByTestId('piggy-card')).toBeVisible()
    await press()
    await expect(page.getByTestId('exit-dialog')).toBeVisible()
    await press()
    await expect(page.getByTestId('exit-dialog')).toHaveCount(0)
    await leave(page)
    await press()
    await expect(page.getByTestId('piggy-card-home')).toBeVisible()
    await expect.poll(shown).toBe(false)
    await page.reload()
    await expect(page.getByTestId('piggy-card-home')).toBeVisible()
    await expect(page.getByTestId('piggy-hub')).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('главный экран и «Мой путь» показывают Копилку; в «Как это работает» есть строка про повторение с промежутками', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, D1)
    await page.evaluate((d) => window.mindloop!.inject({
      piggy: { sets: ['words', 'countries'], day: '', newDone: 0, revDone: 0, revOk: 0 },
      cards: [
        { id: 'w:apple', set: 'words', box: 5, due: '2027-01-01', seen: 5, last: d, gap: 14 },
        { id: 'w:book', set: 'words', box: 1, due: d, seen: 1, last: d },
        { id: 'c:by', set: 'countries', box: 5, due: '2027-01-01', seen: 5, last: d },
        { id: 'c:fr', set: 'countries', box: 5, due: '2027-01-01', seen: 5, last: d },
      ],
    }), D1)
    await expect(page.getByTestId('piggy-home-line')).toHaveText('Ждёт 5 карточек') // 1 повторение + 4 новых
    await expect(page.getByTestId('piggy-home-recalled')).toHaveText('Без подсказки: 1')
    await page.getByRole('button', { name: 'Мой путь' }).click()
    await page.getByTestId('path-more').click()
    const block = page.getByTestId('path-piggy')
    await expect(block).toBeVisible()
    await expect(page.getByTestId('path-met')).toHaveText('Знакомых карточек: 4')
    await expect(page.getByTestId('path-recalled')).toHaveText('Без подсказки после перерыва: слов 1, стран 0')
    await expect(block).toContainText('На пятой ступени: 3.')
    await expect(page.getByTestId('path-boxes').locator('li')).toHaveCount(5)
    await page.getByRole('button', { name: 'Назад' }).click()
    await page.getByRole('button', { name: 'Как это работает' }).click()
    await page.getByText('Копилка', { exact: true }).click()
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
    expect((await intro(page)).startsWith('w:')).toBe(true) // 1-я — слово
    // 2-я — страна: столица — сразу под ней
    const country = COUNTRIES.find((c) => c[1] === 'Россия')!
    expect(await front(page)).toBe(country[1])
    await expect(page.getByTestId('piggy-back').locator('.ptext')).toHaveText(country[2])
    await intro(page)
    await reply(page, 'self'); await reply(page, 'self')
    await page.getByTestId('piggy-more').click()
    await intro(page); await intro(page)
    await reply(page, 'self'); await reply(page, 'self')
    await expect(page.getByTestId('piggy-done')).toBeVisible()
    await page.getByRole('button', { name: 'Назад' }).click()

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

  test('«Алжир → Алжир» и страны с несколькими столицами в выбор из 4 не попадают, обычные страны — попадают', async ({ page }) => {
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
    await expect(page.getByTestId('piggy-start')).toHaveText('Потренироваться без зачёта')
    expect(errors).toEqual([])
  })

  test('полночь посреди урока: говорим про новый день, нажатие никуда не пишется; набор новых сверх четырёх не даёт', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, D1)
    await openPiggy(page)
    await page.getByTestId('set-words').click()
    await page.getByTestId('piggy-start').click()
    await intro(page)
    await expect(page.getByTestId('piggy-card').locator('.eyebrow')).toContainText('2 из 4')
    await page.evaluate(() => window.mindloop!.setDate('2026-12-11'))
    await expect(page.getByTestId('piggy-newday')).toHaveText('Начался новый день. Карточки обновились.')
    let s = await save(page)
    expect(s.cards.map((c) => c.due)).toEqual(['2026-12-11'])
    await expect(page.getByTestId('piggy-counts')).toContainText('Сначала повторим 1, потом посмотрим новые: 4 слова.')
    await page.getByTestId('set-words').click()
    await page.getByTestId('set-countries').click()
    await page.getByTestId('piggy-start').click()
    await intro(page); await intro(page)
    await leave(page)
    await page.getByTestId('set-words').click()
    // познакомился с двумя странами — следующие две карточки будут словами
    await expect(page.getByTestId('piggy-counts')).toContainText('потом посмотрим новые: 2 слова.')
    s = await save(page)
    expect(s.piggy).toMatchObject({ day: '2026-12-11', newDone: 2, revDone: 0 })
    expect(errors).toEqual([])
  })

  test('«Только повторение», «Угадал» и трудные слова в итоге; место под новые остаётся', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, D1, '&choice=1')
    const card = (id: string, box: number) => ({ id, set: 'countries', box, due: D1, seen: 2, last: '2026-12-01' })
    await page.evaluate((cs) => window.mindloop!.inject({ piggy: { sets: ['countries'], day: '', newDone: 0, revDone: 0, revOk: 0 }, cards: cs }), [card('c:by', 3), card('c:fr', 2)])
    await openPiggy(page)
    await expect(page.getByTestId('piggy-counts')).toContainText('Сначала повторим 2, потом посмотрим новые: 4 страны.')
    await expect(page.getByTestId('piggy-sets-now')).toContainText('Сегодня · Страны')
    await page.getByTestId('piggy-repeat').click()
    await expect(page.getByText('Карточка 1 из 2')).toBeVisible()
    const right = async () => { const name = await front(page); const cap = COUNTRIES.find((c) => c[1] === name)![2]; await page.getByTestId('piggy-options').getByRole('button').filter({ hasText: new RegExp(`^${esc(cap)}$`) }).click(); return name }
    const guessedName = await right()
    expect((await page.getByTestId('piggy-guess').boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await expect(page.getByTestId('piggy-card')).toContainText('Верно. Если наугад — спросим завтра, ступень останется прежней')
    await page.getByTestId('piggy-guess').click() // выбрал верно, но наугад
    await right()
    await page.getByTestId('piggy-next').click()
    await expect(page.getByTestId('piggy-done')).toBeVisible() // новых не показали
    await expect(page.getByTestId('piggy-summary')).toHaveText('Повторений: 2, получилось 1')
    await expect(page.getByTestId('piggy-hard')).toContainText(guessedName)
    await expect(page.getByTestId('piggy-done')).toContainText('Повторения закончены')
    await expect(page.getByTestId('piggy-see-new')).toHaveText('Посмотреть 4 новые')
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
    await expect(page.getByTestId('piggy-home-recalled')).toHaveCount(0)
    await page.getByRole('button', { name: 'Мой путь' }).click()
    await page.getByTestId('path-more').click()
    await expect(page.getByTestId('train-levels')).toContainText('уровень 8 → 9')
    await expect(page.getByTestId('path-probe')).toContainText('6 цифр')
    await page.getByRole('button', { name: 'Назад' }).click()
    await openPiggy(page)
    await page.getByTestId('set-words').click()
    await page.getByRole('button', { name: 'Назад' }).click()
    const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('mindloop.v1') as string))
    expect(raw.schema).toBe(8)
    expect(raw.piggy.sets).toEqual(['words'])
    expect(Object.keys(raw.days)).toEqual(['2026-12-05'])
    expect(raw.training.levels).toEqual({ find: 9 })
    expect(raw.probes).toHaveLength(1)
    expect(errors).toEqual([])
  })

  for (const [w, h] of [[360, 640], [390, 900]] as const) test(`выбор набора на ${w}×${h}: плитка под пальцем не сдвигается, даже когда карточки на сегодня закончились`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    await open(page, D1)
    const cards = met4(D1).map((c) => ({ ...c, id: c.set === 'words' ? { 'w:apple': 'c:it', 'w:bread': 'c:es' }[c.id] : c.id, set: 'countries' }))
    await page.evaluate((c) => window.mindloop!.inject({ cards: c } as never), cards)
    await openPiggy(page)
    for (const s of ['countries', 'words', 'countries', 'words', 'words', 'countries']) {
      const tile = page.getByTestId(`set-${s}`)
      await tile.scrollIntoViewIfNeeded()
      const y = () => tile.evaluate((el) => el.getBoundingClientRect().top)
      const before = await y()
      await tile.click()
      expect(Math.abs((await y()) - before)).toBeLessThanOrEqual(1)
    }
  })

  test('светлая тема: надпись на кнопке не сливается с фоном при смене шага (цвет меняется сразу)', async ({ page }) => {
    await open(page, D1)
    expect(await page.locator('.btn').first().evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s')
  })
})
