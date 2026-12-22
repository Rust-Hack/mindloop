import { expect, test } from '@playwright/test'
import { open, watchErrors } from './helpers.ts'

// Герой Mindloop: в карточке вызова, на итоге дня (wink от 60% верных, ниже — oops), картинки реально загрузились.
const loaded = (page: import('@playwright/test').Page, id: string) =>
  page.getByTestId(id).evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)

test('герой в карточке вызова; на итоге дня wink при хорошем результате и oops при слабом', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, '2026-12-13')
  const hero = page.locator('.hero').getByTestId('mascot-hello')
  await expect(hero).toBeVisible()
  const box = await hero.boundingBox()
  expect(box!.width).toBeGreaterThanOrEqual(88)
  expect(box!.width).toBeLessThanOrEqual(128)
  await expect.poll(() => loaded(page, 'mascot-hello')).toBe(true)

  await page.evaluate(() => window.mindloop!.loadDemo(true)) // 16 из 20 = 80%
  await expect(page.getByTestId('summary')).toBeVisible()
  await expect(page.getByTestId('summary').getByTestId('mascot-wink')).toBeVisible()
  await expect(page.getByTestId('mascot-oops')).toHaveCount(0)
  await expect.poll(() => loaded(page, 'mascot-wink')).toBe(true)

  // 59% — слабый (ниже порога 60%), ровно 60% — ещё хороший
  const day = (correct: number) => ({ '2026-12-13': { date: '2026-12-13', memorized: true, yesterday: null, tasks: { find: { correct, total: 100 } } } })
  await page.evaluate((d) => window.mindloop!.inject({ days: d }), day(59))
  await expect(page.getByTestId('summary').getByTestId('mascot-oops')).toBeVisible()
  await expect.poll(() => loaded(page, 'mascot-oops')).toBe(true)
  await page.evaluate((d) => window.mindloop!.inject({ days: d }), day(60))
  await expect(page.getByTestId('summary').getByTestId('mascot-wink')).toBeVisible()
  expect(errors).toEqual([])
})

test('герой виден на главном и в тёмной теме', async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: 'dark', viewport: { width: 390, height: 780 } })
  const page = await ctx.newPage()
  await open(page, '2026-12-13')
  await expect(page.locator('.hero').getByTestId('mascot-hello')).toBeVisible()
  await ctx.close()
})
