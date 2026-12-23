import { expect, test, type Page } from '@playwright/test'
import { checkScreen, open, playDay, watchErrors } from './helpers.ts'

// Версия 1.7: первое знакомство, праздник на свежем итоге, свои цвета в Telegram.
const D = '2026-12-23'
const welcome = (page: Page, more = '') => page.goto(`./?test=1&persist=1&welcome=1&date=${D}${more}`)

test('новичок видит знакомство один раз; «Сначала осмотреться» ведёт на главный', async ({ page }) => {
  const errors = watchErrors(page)
  await welcome(page)
  await expect(page.getByTestId('welcome')).toBeVisible()
  await checkScreen(page)
  await page.getByRole('button', { name: 'Сначала осмотреться' }).click()
  await expect(page.getByRole('button', { name: 'Играть', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Играть', exact: true })).toBeVisible()
  await expect(page.getByTestId('welcome')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('«Начать вызов» сразу открывает первое задание, назад — уже на главный', async ({ page }) => {
  await welcome(page)
  await page.getByRole('button', { name: 'Начать вызов' }).click()
  await expect(page.getByText('Найди на месте').first()).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('welcome')).toHaveCount(0)
})

test('в обычной игре новичка тоже встречают, а игрока с прогрессом — нет', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByTestId('welcome')).toBeVisible()
  await page.evaluate((d) => localStorage.setItem('mindloop.v1', JSON.stringify({ v: 1, schema: 8, days: { [d]: { date: d, memorized: true, yesterday: null, tasks: { find: { correct: 5, total: 6 } } } } })), '2026-12-01')
  await page.reload()
  await expect(page.locator('.top')).toBeVisible()
  await expect(page.getByTestId('welcome')).toHaveCount(0)
})

for (const [width, height] of [[360, 640], [375, 620], [390, 780]] as const) {
  test(`знакомство помещается целиком на ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await welcome(page)
    await expect(page.getByTestId('welcome')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
    await expect(page.getByRole('button', { name: 'Сначала осмотреться' })).toBeInViewport({ ratio: 1 })
  })
}

test('праздник на итоге — один раз: ушёл и вернулся, его уже нет, счёт тот же', async ({ page }) => {
  await open(page, D)
  await playDay(page, D)
  const sum = page.getByTestId('summary')
  await expect(sum.getByTestId('mascot-win')).toBeVisible()
  await expect(sum.locator('.burst')).toHaveCount(1)
  const total = await sum.locator('.total').textContent()
  await page.getByTestId('settings-open').click()
  await page.getByRole('button', { name: 'Назад' }).click()
  await expect(sum.getByTestId('mascot-wink')).toBeVisible()
  await expect(sum.locator('.burst')).toHaveCount(0)
  expect(await sum.locator('.total').textContent()).toBe(total)
})

test('«меньше движения»: частиц не видно, герой не качается', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await open(page, D)
  await expect(page.locator('.hero img').first()).toHaveCSS('animation-name', 'none')
  await playDay(page, D)
  await expect(page.locator('.burst')).toBeHidden()
  await ctx.close()
})

test('Telegram: берём только светлую или тёмную тему, шапку и фон красим в цвет игры', async ({ page }) => {
  await page.route(/supabase\.co|telegram\.org/, (r) => r.abort())
  await page.addInitScript(() => {
    const w = window as unknown as { bars: string[][]; Telegram: unknown }
    w.bars = []
    const set = (n: string) => (c: string) => { w.bars.push([n, c]) }
    w.Telegram = { WebApp: { colorScheme: 'dark', themeParams: { bg_color: '#ff00ff' }, ready() {}, expand() {}, onEvent() {}, setHeaderColor: set('head'), setBackgroundColor: set('bg') } }
  })
  await page.goto('./#tgWebAppData=1')
  await expect(page.getByTestId('welcome')).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { bars: string[][] }).bars)).toEqual([['head', '#0d1c20'], ['bg', '#0d1c20']])
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(13, 28, 32)')
})

test('пришёл по приглашению и отказался — остаётся на главном, знакомство посреди пути не выскакивает', async ({ page }) => {
  await page.goto(`./?test=1&welcome=1&date=${D}&net=mock&tgWebAppStartParam=fabcdef0123`)
  await page.getByRole('button', { name: 'Не сейчас' }).click()
  await expect(page.getByRole('button', { name: 'Играть', exact: true })).toBeVisible()
  await expect(page.getByTestId('welcome')).toHaveCount(0)
})

test('играл только в тренировку или замер — уже не новичок', async ({ page }) => {
  await page.goto('./')
  await page.getByTestId('welcome').waitFor()
  await page.evaluate(() => localStorage.setItem('mindloop.v1', JSON.stringify({ v: 1, schema: 8, probes: [{ date: '2026-12-01', index: 0, back: { span: 5 } }] })))
  await page.reload()
  await expect(page.locator('.top')).toBeVisible()
  await expect(page.getByTestId('welcome')).toHaveCount(0)
})
