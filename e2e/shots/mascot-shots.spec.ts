import { mkdirSync } from 'node:fs'
import { test } from '@playwright/test'
import { open } from '../helpers.ts'

// Снимки героя: главный экран и итог (wink / oops), светлая и тёмная тема, 390×844.
mkdirSync('screenshots', { recursive: true })
for (const dark of [false, true]) {
  test(`герой ${dark ? 'тёмная' : 'светлая'}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: dark ? 'dark' : 'light' })
    const page = await ctx.newPage()
    const t = dark ? 'dark' : 'light'
    await open(page, '2026-12-13')
    await page.screenshot({ path: `screenshots/hero-${t}-today.png` })
    await page.evaluate(() => window.mindloop!.loadDemo(true))
    await page.getByTestId('summary').waitFor()
    await page.screenshot({ path: `screenshots/hero-${t}-summary-wink.png` })
    await page.evaluate(() => window.mindloop!.inject({ days: { '2026-12-13': { date: '2026-12-13', memorized: true, yesterday: null, tasks: { find: { correct: 2, total: 6 }, blink: { correct: 3, total: 8 }, count: { correct: 2, total: 6 } } } } }))
    await page.getByTestId('mascot-oops').waitFor()
    await page.screenshot({ path: `screenshots/hero-${t}-summary-oops.png` })
    await ctx.close()
  })
}
