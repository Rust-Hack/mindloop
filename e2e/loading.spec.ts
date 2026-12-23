import { expect, test } from '@playwright/test'
import { open } from './helpers.ts'

const D = '2026-12-23'
const MAIN = /assets\/index-.*\.js/

test('файл игры не дошёл: не вечная заставка, а понятные слова и кнопка; связь вернулась — игра открылась', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.route(MAIN, (r) => r.abort())
  await page.goto(`./?test=1&date=${D}`)
  await expect(page.locator('.boot-say')).toContainText('Игра не загрузилась. Проверь связь')
  const b = page.getByRole('button', { name: 'Открыть заново' })
  expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  await page.unroute(MAIN)
  await b.click()
  await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible()
  await expect(page.locator('.boot-say')).toHaveCount(0)
})

test('медленная связь: заставка видна сразу, через 3 секунды — «Загружаю игру…», потом игра без следов заставки', async ({ page }) => {
  await page.route(MAIN, async (r) => { await new Promise((ok) => setTimeout(ok, 4500)); await r.continue() })
  await page.goto(`./?test=1&date=${D}`, { waitUntil: 'commit' })
  await expect(page.locator('.boot')).toBeVisible({ timeout: 2000 })
  await expect(page.locator('.boot-say')).toHaveText('Загружаю игру…')
  await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('.boot, .boot-say')).toHaveCount(0)
})

test('оформление внутри страницы, картинки героя докачаны заранее: связь пропала — герой на месте', async ({ page, context }) => {
  const got: string[] = []
  page.on('requestfinished', (r) => { if (/\.(webp|css)/.test(r.url())) got.push(r.url()) })
  await open(page, D)
  await expect.poll(() => new Set(got.filter((u) => u.includes('.webp'))).size, { timeout: 10_000 }).toBe(9)
  expect(got.filter((u) => u.includes('.css'))).toEqual([])
  await context.setOffline(true)
  await page.evaluate(() => window.mindloop!.loadDemo(true))
  await expect.poll(() => page.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0))).toBe(true)
})

test('игра грузится дольше 15 секунд: можно подождать или открыть заново, игра всё равно откроется сама', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  let free = () => {}
  const wait = new Promise<void>((ok) => { free = ok })
  await page.route(MAIN, async (r) => { await wait; await r.continue() })
  await page.clock.install()
  await page.goto(`./?test=1&date=${D}`, { waitUntil: 'commit' })
  await expect(page.locator('.boot')).toBeVisible()
  await page.clock.fastForward(16_000)
  await expect(page.locator('.boot-say')).toContainText('Связь медленная, игра ещё загружается')
  await expect(page.getByRole('button', { name: 'Открыть заново' })).toBeInViewport({ ratio: 1 })
  free()
  await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible()
  await expect(page.locator('.boot-say')).toHaveCount(0)
})
