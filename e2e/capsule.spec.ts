import { expect, test, type Page } from '@playwright/test'
import { open, playDay, watchErrors } from './helpers.ts'

const D1 = '2026-12-21'
const D2 = '2026-12-22'
const saved = (page: Page) => page.evaluate(() => window.mindloop!.save())
const setDay = (page: Page, d: string, clock = '12:00') => page.evaluate(([x, c]) => { window.mindloop!.setClock(c as string); window.mindloop!.setDate(x as string) }, [d, clock] as const)

const PAIRS = [{ word: 'маяк', glyph: 'star-blue', story: 'Вместо луча маяк посылает в небо синюю звезду.' }, { word: 'гриб', glyph: 'circle-green' }, { word: 'пирог', glyph: 'diamond-orange' }]
/** Капсула, собранная в указанный час по Минску. */
const capsule = (day: string, time = '20:00', over: Record<string, unknown> = {}) => ({ id: `${day}:t`, day, madeOn: day, madeAt: Date.parse(`${day}T${time}:00+03:00`), pairs: PAIRS, forecast: 2, answers: [], hintNow: false, ...over })
const inject = (page: Page, p: Record<string, unknown>) => page.evaluate((x) => window.mindloop!.inject(x), p)

async function build(page: Page, glyph: string) {
  const [shape, color] = glyph.split('-')
  await page.getByRole('button', { name: 'Собрать значок' }).click()
  const check = page.getByRole('button', { name: 'Проверить' })
  await expect(check).toBeDisabled()
  await page.locator(`[data-shape="${shape}"]`).click()
  await expect(check).toBeDisabled()
  await page.locator(`[data-color="${color}"]`).click()
  await check.click()
}
const next = (page: Page) => page.getByTestId('capsule-verdict').getByRole('button').click()

test('два дня подряд: собрал капсулу в вызове — назавтра открыл; прогноз и три числа сходятся; ошибка возвращается', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = watchErrors(page)
  await open(page, D1)
  await playDay(page, D1, { forecast: 2 })
  await expect(page.getByTestId('capsule-tomorrow')).toHaveText('Завтра откроем капсулу и вспомним три пары. Твой прогноз — две.')
  const c = (await saved(page)).capsule!
  expect(c.pairs).toHaveLength(3)
  expect(c.pairs[0]!.story).toBeTruthy()
  expect((await saved(page)).days[D1]).toMatchObject({ memorized: false, yesterday: null })
  await setDay(page, D2)
  await expect(page.getByTestId('capsule-card')).toContainText('Капсула готова')
  await expect(page.getByTestId('capsule-card')).not.toContainText('прогноз', { ignoreCase: true }) // прогноз до ответа не напоминаем
  await expect(page.getByRole('button', { name: 'Сразу к вызову' })).toBeVisible()
  await page.getByRole('button', { name: 'Открыть капсулу' }).click()
  // 1 — собрал сам
  await expect(page.getByTestId('capsule-word')).toHaveText(c.pairs[0]!.word)
  await expect(page.locator('[data-testid=capsule-open] svg[role=img]')).toHaveCount(0) // сначала только слово
  await build(page, c.pairs[0]!.glyph)
  await expect(page.getByTestId('capsule-verdict')).toContainText('Точно!')
  await next(page)
  // 2 — с подсказкой
  await page.getByRole('button', { name: 'Показать варианты' }).click()
  await expect(page.getByTestId('capsule-options').getByRole('button')).toHaveCount(6)
  await page.locator(`[data-glyph="${c.pairs[1]!.glyph}"]`).click()
  await expect(page.getByTestId('capsule-verdict')).toContainText('Узнал верно!')
  await next(page)
  // 3 — форма верная, цвет нет
  const [shape, color] = c.pairs[2]!.glyph.split('-')
  await build(page, `${shape}-${color === 'red' ? 'blue' : 'red'}`)
  await expect(page.getByTestId('capsule-verdict')).toContainText('Вот эта пара')
  await expect(page.getByTestId('capsule-verdict')).toContainText('Форма совпала')
  await next(page)
  await expect(page.getByTestId('capsule-line')).toHaveText('Прогноз был — 2. Ещё одну узнал с подсказкой. Одна пока не получилась.')
  await expect(page.getByTestId('capsule-result')).toContainText(`вернётся «${c.pairs[2]!.word}»`)
  const s = await saved(page)
  expect(s.capsule).toBeNull()
  expect(s.capsules).toHaveLength(1)
  expect(s.capsules[0]).toMatchObject({ day: D1, openedOn: D2, hours: 24, size: 3, forecast: 2, built: 1, hinted: 1, missed: 1 })
  expect(s.carry).toMatchObject({ word: c.pairs[2]!.word, glyph: c.pairs[2]!.glyph })
  // дальше — сразу вызов, и в новой капсуле есть вернувшаяся пара
  await page.getByRole('button', { name: 'К вызову дня' }).click()
  await playDay(page, D2, { started: true, seen: true, forecast: null })
  const c2 = (await saved(page)).capsule!
  expect(c2.pairs.filter((p) => p.back).map((p) => p.word)).toEqual([c.pairs[2]!.word])
  expect(c2.pairs).toHaveLength(3)
  await expect(page.getByTestId('capsule-tomorrow')).toHaveText('Завтра откроем капсулу и вспомним три пары.')
  await expect(page.getByTestId('streak')).toHaveText('Серия: 2 дня')
  expect(errors).toEqual([])
})

test('капсула сохранена сразу после последней пары, даже если вызов не доиграли', async ({ page }) => {
  await open(page, D1)
  await inject(page, { seenHowTo: { find: true, capsule: true, blink: true }, progress: { v: 2, date: D1, hadYesterday: false, n: 1, done: 0, correct: 0, tasks: { find: { correct: 5, total: 6 } }, yesterday: null } })
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await page.getByRole('button', { name: 'Дальше' }).click()
  await page.waitForTimeout(80) // второе касание сразу за первым не считается
  await page.getByRole('button', { name: 'Прошлая пара' }).click() // листает сам, времени на пару нет
  await page.waitForTimeout(80) // второе касание сразу за первым не считается
  await page.getByRole('button', { name: 'Дальше' }).click()
  await page.waitForTimeout(80) // второе касание сразу за первым не считается
  await page.getByRole('button', { name: 'Дальше' }).click()
  await page.waitForTimeout(80) // второе касание сразу за первым не считается
  expect((await saved(page)).capsule).toBeNull()
  await page.getByRole('button', { name: 'Запомнил' }).click()
  await expect(page.getByTestId('capsule-forecast')).toBeVisible()
  expect((await saved(page)).capsule!.pairs).toHaveLength(3)
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
  // вернулся: пары заново не показывают, сразу прогноз
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await page.locator('[data-forecast="3"]').click()
  expect((await saved(page)).capsule!.forecast).toBe(3)
  expect((await saved(page)).progress).toMatchObject({ n: 2 })
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
  await setDay(page, D2)
  await expect(page.getByRole('button', { name: 'Открыть капсулу' })).toBeVisible()
  expect(Object.keys((await saved(page)).days)).toEqual([]) // а серия задним числом не появилась
})

test('рано: через полночь капсула ещё закрыта и пишет время; вызов доступен', async ({ page }) => {
  await open(page, D2)
  await page.evaluate(() => window.mindloop!.setClock('00:10'))
  await inject(page, { capsule: capsule(D1, '23:55') })
  await expect(page.getByTestId('capsule-card')).toContainText('Капсула откроется в 05:55')
  await expect(page.getByRole('button', { name: 'Открыть капсулу' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible()
  await setDay(page, D2, '05:56')
  await expect(page.getByTestId('capsule-card')).toContainText('прошло 6 часов')
  await expect(page.getByRole('button', { name: 'Открыть капсулу' })).toBeVisible()
})

test('пропустил три дня: капсула ждёт и честно называет срок; новую без спроса не подменяет', async ({ page }) => {
  await open(page, '2026-12-24', '&clock=20:00')
  await inject(page, { capsule: capsule(D1), seenHowTo: { find: true, capsule: true }, progress: { v: 2, date: '2026-12-24', hadYesterday: false, n: 1, done: 0, correct: 0, tasks: { find: { correct: 5, total: 6 } }, yesterday: null } })
  await expect(page.getByTestId('capsule-card')).toContainText('прошло 3 дня')
  await page.getByRole('button', { name: 'Продолжить вызов' }).click()
  await expect(page.getByTestId('capsule-ask')).toContainText('Прошлая капсула ещё ждёт')
  await page.getByRole('button', { name: 'Оставить прошлую' }).click()
  const s = await saved(page)
  expect(s.capsule!.day).toBe(D1)
  expect(s.progress).toMatchObject({ n: 2 })
})

test('больше недели: капсула устарела, предлагаем новую; пропустить новую можно', async ({ page }) => {
  await open(page, '2026-12-30')
  await inject(page, { capsule: capsule(D1), seenHowTo: { find: true, capsule: true, blink: true }, progress: { v: 2, date: '2026-12-30', hadYesterday: false, n: 1, done: 0, correct: 0, tasks: { find: { correct: 5, total: 6 } }, yesterday: null } })
  await expect(page.getByRole('button', { name: 'Открыть капсулу' })).toHaveCount(0)
  await expect(page.getByTestId('capsule-card')).toContainText('больше недели')
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await expect(page.getByTestId('capsule-show')).toBeVisible()
  await page.getByRole('button', { name: 'Сегодня без капсулы' }).click()
  expect((await saved(page)).progress).toMatchObject({ n: 2 })
})

test('перезагрузка: подсказка и ответы не слетают, изменить ответ нельзя', async ({ page }) => {
  await page.goto(`./?test=1&persist=1&date=${D2}`)
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.evaluate((c) => { const w = window.mindloop!; w.inject({ capsule: c }); w.setSaved() }, capsule(D1))
  await page.getByRole('button', { name: 'Открыть капсулу' }).click()
  await build(page, 'star-red') // неверно и окончательно
  await expect(page.getByTestId('capsule-verdict')).toContainText('Твой ответ — красная звезда')
  await page.reload()
  await page.getByRole('button', { name: 'Продолжить капсулу' }).click()
  await expect(page.getByTestId('capsule-word')).toHaveText('гриб')
  await page.getByRole('button', { name: 'Показать варианты' }).click()
  const before = await page.getByTestId('capsule-options').getByRole('button').evaluateAll((b) => b.map((x) => x.getAttribute('data-glyph')))
  await page.reload()
  await page.getByRole('button', { name: 'Продолжить капсулу' }).click()
  await expect(page.getByRole('button', { name: 'Собрать значок' })).toHaveCount(0) // подсказку взял — сборки больше нет
  const after = await page.getByTestId('capsule-options').getByRole('button').evaluateAll((b) => b.map((x) => x.getAttribute('data-glyph')))
  expect(after).toEqual(before)
  await page.locator('[data-glyph="circle-green"]').click()
  await next(page)
  await page.getByRole('button', { name: 'Не помню' }).click()
  await next(page)
  await expect(page.getByTestId('capsule-line')).toHaveText('Прогноз был — 2. Одну узнал с подсказкой. Две пока не получились.')
  expect((await saved(page)).carry).toMatchObject({ word: 'маяк' })
  await page.evaluate(() => localStorage.clear())
})

test('обновление с прошлой версии: показанные вчера пары спрашиваем по-старому, сразу после них — новый вызов с капсулой', async ({ page }) => {
  await page.addInitScript((raw) => { if (!localStorage.getItem('mindloop.v1')) localStorage.setItem('mindloop.v1', raw) }, JSON.stringify({
    v: 1, schema: 4, soundOn: false, seenHowTo: { find: true, yesterday: true, blink: true, count: true }, progress: null, cards: [], probes: [],
    days: { [D1]: { date: D1, memorized: true, yesterday: null, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 7, total: 8 }, count: { correct: 4, total: 6 } } } },
  }))
  await page.goto(`./?test=1&persist=1&date=${D2}`)
  await expect(page.getByTestId('streak')).toHaveText('Серия: 1 день')
  await expect(page.getByTestId('yesterday-note')).toContainText('ответ выберешь из вариантов')
  await page.getByRole('button', { name: 'Играть' }).click()
  await expect(page.locator('.bar-label')).toContainText('выбор из вариантов')
  for (let i = 0; i < 5; i++) {
    const q = await page.evaluate(([d, k]) => window.mindloop!.pairQuestion(d as string, k as number), [D1, i] as const)
    await expect(page.getByTestId('quiz-word')).toHaveText(q.word)
    await page.locator(`[data-glyph="${q.answer}"]`).click()
  }
  await expect(page.getByTestId('find-grid')).toBeVisible()
  const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('mindloop.v1') as string))
  expect(raw.schema).toBe(8)
  expect(raw.progress).toMatchObject({ v: 2, n: 1, yesterday: { correct: 5, total: 5 } })
  expect(raw.days[D1].tasks.find).toEqual({ correct: 5, total: 6 })
  expect(raw.soundOn).toBe(false)
  await page.evaluate(() => localStorage.clear())
})

test('обновление застало посреди вызова: он доигрывается по правилам прошлой версии', async ({ page }) => {
  await open(page, D1)
  await inject(page, { seenHowTo: { find: true, yesterday: true }, progress: { date: D1, hadYesterday: false, n: 1, done: 0, correct: 0, tasks: { find: { correct: 5, total: 6 } }, yesterday: null } })
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await expect(page.getByText('Запомни пару (1 из 5)')).toBeVisible()
  await expect(page.locator('.steps li')).toHaveCount(5)
})

for (const scheme of ['light', 'dark'] as const) for (const [w, h] of [[360, 640], [390, 844]] as const) {
  test(`капсула на ${w}×${h}, ${scheme === 'light' ? 'светлая' : 'тёмная'}: кнопки от 44 px, текст от 16 px, всё без прокрутки`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.setViewportSize({ width: w, height: h })
    await open(page, D2)
    await inject(page, { capsule: capsule(D1) })
    await expect(page.getByRole('button', { name: 'Открыть капсулу' })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: 'Сразу к вызову' })).toBeInViewport({ ratio: 1 })
    const fits = async () => {
      expect(await page.evaluate(() => [...document.querySelectorAll('main button')].filter((b) => { const r = b.getBoundingClientRect(); return r.height < 44 || r.width < 44 }).map((b) => b.textContent || b.getAttribute('aria-label')))).toEqual([])
      expect(await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()) && parseFloat(getComputedStyle(e).fontSize) < 16).length)).toBe(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      expect(await page.evaluate(() => Math.max(...[...document.querySelectorAll('main button')].map((b) => b.getBoundingClientRect().bottom)) - window.innerHeight)).toBeLessThanOrEqual(0)
    }
    await page.getByRole('button', { name: 'Открыть капсулу' }).click()
    await fits()
    await page.getByRole('button', { name: 'Собрать значок' }).click()
    await fits()
    await page.locator('[data-shape="star"]').click()
    await page.locator('[data-color="red"]').click()
    await fits()
    await page.getByRole('button', { name: 'Проверить' }).click()
    await fits()
    await next(page)
    await page.getByRole('button', { name: 'Показать варианты' }).click()
    await fits()
  })
}

for (const [w, h] of [[320, 568], [390, 780]] as const) test(`капсула на ${w}×${h}: слово и капсула стоят на месте от вопроса до ответа, без прокрутки`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h })
  await open(page, D2)
  await inject(page, { capsule: capsule(D1) })
  await page.getByRole('button', { name: 'Открыть капсулу' }).click()
  const at = () => page.evaluate(() => [...['.pair-word', '.recall-line', '.capsule-art'].map((s) => Math.round(document.querySelector(s)!.getBoundingClientRect().top)), document.documentElement.scrollHeight - window.innerHeight])
  const was = await at()
  expect(was[3]).toBe(0)
  await page.getByRole('button', { name: 'Собрать значок' }).click()
  expect(await at()).toEqual(was)
  await page.locator('[data-shape="star"]').click()
  await page.locator('[data-color="green"]').click()
  expect(await at()).toEqual(was)
  await page.getByRole('button', { name: 'Проверить' }).click()
  await expect(page.getByTestId('capsule-verdict')).toContainText('Вот эта пара')
  expect(await at()).toEqual(was)
  await next(page)
  await page.getByRole('button', { name: 'Показать варианты' }).click()
  expect(await at()).toEqual(was)
})
