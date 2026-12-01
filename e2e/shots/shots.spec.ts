import { mkdirSync } from 'node:fs'
import { test } from '@playwright/test'
import { open, playDay, quiz } from '../helpers.ts'

const DIR = 'screenshots'
mkdirSync(DIR, { recursive: true })

const RUNS = [
  { name: '390x844', w: 390, h: 844, dark: false, full: true },
  { name: '360x740', w: 360, h: 740, dark: false, full: true },
  { name: '390x844-dark', w: 390, h: 844, dark: true, full: false },
  { name: '375x620', w: 375, h: 620, dark: false, full: false },
  { name: '1280x800', w: 1280, h: 800, dark: false, full: false },
  { name: '1280x800-dark', w: 1280, h: 800, dark: true, full: false },
]

for (const run of RUNS) {
  test(`снимки ${run.name}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: run.w, height: run.h }, colorScheme: run.dark ? 'dark' : 'light' })
    const page = await ctx.newPage()
    const shot = async (n: string) => { await page.screenshot({ path: `${DIR}/${run.name}-${n}.png` }) }
    // run.full — все экраны; иначе только главный и итог
    const keep = (n: string) => run.full || /^(today|summary|today-waits|today-done)/.test(n)
    const step = async (n: string) => { if (keep(n)) await shot(n) }

    await open(page, '2026-12-01', run.full ? '&speed=1' : '')
    await shot('today')
    await playDay(page, '2026-12-01', { step, wrongRounds: [2] })
    await shot('summary')
    await page.evaluate(() => window.mindloop!.setDate('2026-12-02'))
    await shot('today-waits')
    if (run.full) {
      await playDay(page, '2026-12-02', { yesterdayDate: '2026-12-01', yesterdayRight: true, step: async (n) => { if (n === 'yesterday-quiz') await shot('yesterday-quiz') } })
      await shot('summary-day2')
      await page.getByRole('button', { name: 'Как это работает' }).click()
      await shot('about')
      await page.getByRole('button', { name: 'Назад' }).click()
      await page.evaluate(() => { window.mindloop!.loadDemo() })
      await page.getByRole('button', { name: 'Мой путь' }).click()
      await shot('path')
      await page.getByRole('button', { name: 'Назад' }).click()
    }
    await ctx.close()
  })
}
void quiz
