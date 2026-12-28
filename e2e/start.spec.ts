// Версия 1.9.1: вызов дня начинается мягче, а в выходные новичок видит, что день трудный.
import { expect, test, type Page } from '@playwright/test'
import { checkScreen, findTaken, open, watchErrors } from './helpers.ts'

const day = (date: string) => ({ date, memorized: false, yesterday: null, blinkGen: 2, tasks: { find: { correct: 3, total: 6 }, blink: { correct: 3, total: 8 }, count: { correct: 3, total: 6 } } })
const inject = (page: Page, ...d: string[]) => page.evaluate((x) => window.mindloop!.inject(x as never), { days: Object.fromEntries(d.map((x) => [x, day(x)])), seenHowTo: { find: true } })

/** Сколько значков показали в каждом раунде: считаем, пока они на экране. */
async function sizes(page: Page, rounds: number): Promise<number[]> {
  const grid = page.locator('[data-testid=find-grid][data-answer]')
  const out: number[] = []
  for (let k = 1; k <= rounds; k++) {
    const h = await page.waitForFunction((x) => {
      const n = parseInt(document.querySelector('.task-n')?.textContent ?? ''), p = document.querySelector('.task-find .prompt')?.textContent ?? ''
      return n === x && p.startsWith('Запомни') && document.querySelectorAll('.find-cell svg').length
    }, k)
    out.push(await h.jsonValue() as number)
    await grid.waitFor({ timeout: 15_000 })
    await grid.locator('button').nth(Number(await grid.getAttribute('data-answer'))).click()
    await findTaken(page, k)
  }
  return out
}

test('«Найди на месте»: три значка в первом раунде, шесть в последнем', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, '2026-12-29', '&speed=0.3')
  await inject(page)
  await page.getByRole('button', { name: 'Играть', exact: true }).click()
  expect(await sizes(page, 6)).toEqual([3, 4, 5, 6, 6, 6])
  expect(errors).toEqual([])
})

test('прошлые вызовы: до 29.12 — какими были, с 29.12 — с мягким началом', async ({ page }) => {
  for (const [past, first] of [['2026-12-28', 5], ['2026-12-29', 3]] as const) {
    await open(page, '2026-12-30', '&net=mock&plus=mine&speed=0.3')
    await inject(page, '2026-12-27')
    await page.getByTestId('plus-open').click()
    await page.getByTestId('plus-past').click()
    await page.getByTestId(`past-${past}`).click()
    expect(await sizes(page, 1)).toEqual([first])
  }
})

for (const [width, height] of [[320, 568], [360, 640], [390, 780]] as const) {
  test(`воскресенье новичка на ${width}×${height}: день трудный, в понедельник легче`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page, '2027-01-03')
    await inject(page, '2027-01-03')
    await expect(page.getByTestId('weekend-hint')).toHaveText('День трудный, в понедельник легче.')
    await checkScreen(page)
    if (width > 320) {
      const bottom = await page.evaluate(() => Math.max(...[...document.querySelectorAll('[data-testid=summary] button')].map((b) => b.getBoundingClientRect().bottom)))
      expect(bottom).toBeLessThanOrEqual(height)
    }
    // уже есть с чем сравнить — вместо подсказки прошлое воскресенье
    await inject(page, '2026-12-27', '2027-01-03')
    await expect(page.getByTestId('summary')).toContainText('такая же сложность')
    await expect(page.getByTestId('weekend-hint')).toHaveCount(0)
  })
}

test('в лёгкий день про трудность молчим', async ({ page }) => {
  await open(page, '2026-12-29')
  await inject(page, '2026-12-29')
  await expect(page.getByTestId('summary')).toBeVisible()
  await expect(page.getByTestId('weekend-hint')).toHaveCount(0)
})
