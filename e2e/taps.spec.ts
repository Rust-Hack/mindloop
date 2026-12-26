// Второе касание того же места, когда экран уже сменился: не должно нажимать кнопку, которой человек ещё не видел.
import { expect, test, type Page } from '@playwright/test'

const D = '2026-12-29'
const go = (page: Page, extra = '') => page.goto(`./?test=1&date=${D}&taps=1${extra}`)
/** Два касания в одну точку, как пальцем: 90 мс между ними. */
async function twice(page: Page, name: string) {
  const b = (await page.getByRole('button', { name, exact: true }).boundingBox())!
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2] as const
  await page.mouse.click(x, y)
  await page.waitForTimeout(90)
  await page.mouse.click(x, y)
}

for (const [w, h] of [[375, 667], [320, 568], [390, 844]] as const) {
  test(`двойное касание на ${w}×${h}: правила и капсула не пропускаются`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    await go(page, '&welcome=1')
    await twice(page, 'Начать вызов')
    await page.waitForTimeout(400)
    await expect(page.getByTestId('howto')).toBeVisible()
    expect((await page.evaluate(() => window.mindloop!.save())).seenHowTo.find).toBeUndefined()

    await go(page)
    await page.evaluate((date) => window.mindloop!.inject({ progress: { v: 2, date, hadYesterday: false, n: 1, done: 0, correct: 0, tasks: { find: { correct: 6, total: 6 } }, yesterday: null, pt: 1 } } as never), D)
    await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
    await page.waitForTimeout(400)
    await twice(page, 'Понятно')
    await page.waitForTimeout(400)
    await expect(page.getByTestId('capsule-show')).toBeVisible()
    expect((await page.evaluate(() => window.mindloop!.save())).progress).toMatchObject({ n: 1 })
  })
}

test('спокойные нажатия подряд защита не трогает', async ({ page }) => {
  await go(page)
  await page.getByTestId('settings-open').click()
  await page.waitForTimeout(400)
  const s = page.getByTestId('set-sound')
  for (const on of ['false', 'true', 'false']) { await s.click(); await expect(s).toHaveAttribute('aria-checked', on) }
})
