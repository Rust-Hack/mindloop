import { expect, test } from '@playwright/test'
import { exitAndResume, open, playDay, watchErrors } from './helpers.ts'

test('«Сегодня» открывается без ошибок, без Phaser и без Telegram; видно сложность дня', async ({ page }) => {
  const errors = watchErrors(page)
  const scripts: string[] = []
  page.on('request', (r) => scripts.push(r.url()))
  await page.goto('./?test=1&date=2026-12-02')
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
  await expect(page.getByText('3 задания и «Вчерашнее», около 4 минут')).toBeVisible()
  await expect(page.getByTestId('level')).toHaveText('Сегодня: среда, средне')
  const play = page.getByRole('button', { name: 'Играть' })
  await expect(play).toBeVisible()
  expect((await play.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await expect(page.getByRole('button', { name: 'Мой путь' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Как это работает' })).toBeVisible()
  expect(scripts.some((u) => /phaser|blink|telegram/i.test(u))).toBe(false)
  expect(errors).toEqual([])
})

test('полный вызов дня без ошибок; Phaser грузится только на «Где мигнуло»; в чате первого дня нет «вчерашнее»', async ({ page }) => {
  test.setTimeout(90_000)
  const errors = watchErrors(page)
  const scripts: string[] = []
  page.on('request', (r) => r.resourceType() === 'script' && scripts.push(r.url()))
  await open(page, '2026-12-01')
  await page.getByRole('button', { name: 'Играть' }).click()
  await expect(page.getByTestId('howto')).toBeVisible() // «Как играть» перед первым разом
  expect(scripts.some((u) => /blink/i.test(u))).toBe(false)
  await page.goto('./?test=1&date=2026-12-01')
  await playDay(page, '2026-12-01')
  expect(scripts.some((u) => /blink/i.test(u))).toBe(true)
  expect(errors).toEqual([])
  const saved = await page.evaluate(() => window.mindloop!.save())
  expect(Object.keys(saved.days)).toEqual(['2026-12-01'])
  expect(saved.progress).toBeNull()
  expect(saved.days['2026-12-01']?.tasks.find?.correct).toBe(6)
  // итог: ни «Играть», ни «Продолжить» — переиграть нельзя
  await expect(page.getByRole('button', { name: 'Играть' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Продолжить' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Отправить в чат' }).click()
  expect(await page.evaluate(() => window.mindloop!.share.last)).toMatch(/^Mindloop · 01\.12 · 🟩🟩🟩 · серия 1\nСыграть тоже: https:\/\//)
  expect(await page.evaluate(() => window.mindloop!.share.last)).not.toContain('вчерашнее')
  expect(errors).toEqual([])
})

test('выход с подтверждением и продолжение с того же места; ответы не меняются; переиграть нельзя', async ({ page }) => {
  test.setTimeout(90_000)
  const errors = watchErrors(page)
  await open(page, '2026-12-01')
  await playDay(page, '2026-12-01', { wrongRounds: [0], exitAfterFind: 2 })
  const saved = await page.evaluate(() => window.mindloop!.save())
  expect(saved.days['2026-12-01']?.tasks.find).toEqual({ correct: 5, total: 6 }) // первая ошибка осталась ошибкой
  await expect(page.getByRole('button', { name: /Играть|Продолжить/ })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('второй выход в другом шаге: «Продолжить» ведёт на тот же шаг, а не в начало', async ({ page }) => {
  await open(page, '2026-12-01')
  await page.getByRole('button', { name: 'Играть' }).click()
  await page.getByTestId('howto').getByRole('button', { name: 'Понятно' }).click()
  const grid = page.locator('[data-testid=find-grid][data-answer]')
  for (let k = 0; k < 3; k++) {
    await expect(grid).toBeVisible()
    await grid.locator('button').nth(Number(await grid.getAttribute('data-answer'))).click()
    await expect(grid).toHaveCount(0)
  }
  await expect(grid).toBeVisible()
  await exitAndResume(page, 3)
  await expect(grid).toBeVisible()
  expect((await page.evaluate(() => window.mindloop!.save())).progress).toMatchObject({ n: 0, done: 3, correct: 3 })
})

test('полночь: начатый вызов доигрывается под своей датой, а не начинается заново', async ({ page }) => {
  test.setTimeout(90_000)
  await open(page, '2026-12-01')
  await playDay(page, '2026-12-01', { midnightAfterFind: { at: 2, next: '2026-12-02' }, noSummary: true })
  await expect(page.getByTestId('level')).toHaveText('Сегодня: среда, средне')
  await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible() // новый день ещё не сыгран
  const saved = await page.evaluate(() => window.mindloop!.save())
  expect(Object.keys(saved.days)).toEqual(['2026-12-01'])
})

test('два дня подряд: «Вчерашнее» спрашивает именно вчерашние пары', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = watchErrors(page)
  await open(page, '2026-12-01')
  await playDay(page, '2026-12-01')
  await page.evaluate(() => window.mindloop!.setDate('2026-12-02'))
  await expect(page.getByTestId('yesterday-note')).toContainText('Вчерашнее ждёт')
  await expect(page.getByTestId('streak')).toHaveText('Серия: 1 день')
  await playDay(page, '2026-12-02', { yesterdayDate: '2026-12-01', yesterdayRight: false })
  const saved = await page.evaluate(() => window.mindloop!.save())
  expect(saved.days['2026-12-02']?.yesterday).toEqual({ correct: 0, total: 5 })
  await expect(page.getByTestId('streak')).toHaveText('Серия: 2 дня')
  await page.getByRole('button', { name: 'Отправить в чат' }).click()
  expect(await page.evaluate(() => window.mindloop!.share.last)).toContain('вчерашнее 🟥')
  expect(errors).toEqual([])
})

test('пропуск дня: серия сбрасывается и честно пишет, сколько было', async ({ page }) => {
  await open(page, '2026-12-01')
  await page.evaluate(() => window.mindloop!.loadDemo())
  await page.evaluate(() => window.mindloop!.setDate('2026-12-20'))
  await expect(page.getByTestId('streak')).toContainText('Серия сбросилась: было 12 дней')
  await expect(page.getByTestId('yesterday-note')).toContainText('пропали')
})

test('«Мой путь» и «Как это работает» открываются', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, '2026-12-13')
  await page.evaluate(() => window.mindloop!.loadDemo())
  await page.getByRole('button', { name: 'Мой путь' }).click()
  await expect(page.getByText('Стал лучше в игре').first()).toBeVisible()
  await expect(page.locator('svg.chart')).toHaveCount(4)
  // подписей меньше 16 px на экране нет
  const small = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()) && parseFloat(getComputedStyle(e).fontSize) < 16).length)
  expect(small).toBe(0)
  await page.getByRole('button', { name: 'Назад' }).click()
  await page.getByRole('button', { name: 'Как это работает' }).click()
  await expect(page.getByText('Чего мы не обещаем')).toBeVisible()
  expect(errors).toEqual([])
})

for (const [w, h] of [[375, 620], [360, 640]] as const) {
  test(`итог дня без прокрутки на ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    await open(page, '2026-12-13')
    await page.evaluate(() => window.mindloop!.loadDemo(true))
    await expect(page.getByTestId('summary')).toBeVisible()
    // с 0.3 под ссылками на низком экране лежит карточка «Тренировка»: итог и кнопки видны без прокрутки, карточка — ниже
    const bottom = await page.evaluate(() => Math.max(...[...document.querySelectorAll('[data-testid=summary] button, .links button')].map((b) => b.getBoundingClientRect().bottom)))
    expect(bottom).toBeLessThanOrEqual(await page.evaluate(() => window.innerHeight))
    await expect(page.getByTestId('train-card')).toBeAttached()
    await expect(page.getByRole('button', { name: 'Как это работает' })).toBeInViewport()
  })
}

test('закрытое хранилище: игра открывается и честно говорит, что прогресс не сохранится', async ({ page }) => {
  const errors = watchErrors(page)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('закрыто') } })
  })
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Прогресс не сохраняется в этом браузере')
  await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible()
  expect(errors).toEqual([])
})
