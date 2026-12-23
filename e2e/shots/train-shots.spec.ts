import { mkdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { open } from '../helpers.ts'
import { answerSet, startBlock, withProbe } from '../trainhelpers.ts'

const DIR = 'screenshots'
mkdirSync(DIR, { recursive: true })
const RUNS = [
  { name: '390x844', w: 390, h: 844, dark: false },
  { name: '360x740', w: 360, h: 740, dark: false },
  { name: '390x844-dark', w: 390, h: 844, dark: true },
  { name: '360x740-dark', w: 360, h: 740, dark: true },
]

for (const run of RUNS) {
  test(`снимки тренировки и замера ${run.name}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: run.w, height: run.h }, colorScheme: run.dark ? 'dark' : 'light' })
    const page = await ctx.newPage()
    const shot = async (n: string) => { await page.waitForTimeout(/show|stop$/.test(n) ? 0 : 350); await page.screenshot({ path: `${DIR}/${run.name}-v03-${n}.png` }) }
    // тренировка из всех новых заданий: по снимку на каждое
    await open(page, '2026-12-07', '&plan=shift,next,order,palace&short=1&speed=0.2')
    await withProbe(page)
    await shot('today-card')
    await page.getByTestId('train-start').click()
    await page.getByRole('button', { name: 'Дни и подробности' }).click()
    await shot('today-card-open')
    await page.getByRole('button', { name: 'Назад' }).click()
    await page.evaluate(() => { window.mindloop!.loadDemo(true) })
    await shot('today-done')
    await page.evaluate(() => { window.mindloop!.reset(); window.mindloop!.inject({ probes: [{ date: '2026-11-20', index: 0, stop: { acc: 90, rt: 500, hits: 0, misses: 0, falseAlarms: 0, total: 70 } }] }) })
    await page.getByTestId('train-start').click()
    await shot('train-choose')
    await page.getByTestId('format-full').click()
    await shot('block-intro')
    await page.getByRole('button', { name: 'Начать блок' }).click()
    await page.getByTestId('howto').waitFor()
    await shot('howto-shift')
    await page.getByTestId('howto').getByRole('button', { name: 'Понятно' }).click()
    await page.locator('[data-testid=shift][data-answer]').waitFor()
    await shot('shift')
    await answerSet(page, 'shift', 20)
    await startBlock(page)
    await page.locator('[data-testid=next][data-answer]').waitFor()
    await shot('next')
    await answerSet(page, 'next', 10)
    await startBlock(page)
    await page.locator('[data-testid=order]').waitFor()
    await page.waitForTimeout(900)
    await shot('order-show')
    await page.locator('[data-testid=order][data-answer]').waitFor()
    await shot('order-input')
    await answerSet(page, 'order', 5)
    await startBlock(page)
    await page.getByTestId('palace-show').waitFor()
    await shot('palace-show')
    await page.getByTestId('palace-wait').waitFor({ timeout: 20000 })
    await shot('palace-wait')
    await answerSet(page, 'palace', 6)
    await page.getByTestId('train-summary').waitFor()
    await shot('train-summary')
    await page.getByRole('button', { name: 'Готово' }).click()
    await shot('today-after')
    // замер
    await page.evaluate(() => window.mindloop!.inject({ probes: [] }))
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await shot('today-probe-card')
    await page.getByTestId('probe-start').click()
    await shot('probe-intro')
    await page.getByRole('button', { name: 'Начать', exact: true }).click()
    await page.getByTestId('howto').getByRole('button', { name: 'Понятно' }).click()
    await page.locator('.stop-stage[data-go]').first().waitFor({ timeout: 10000 })
    await shot('stop')
    await page.evaluate(() => new Promise<void>((res) => { const t = setInterval(() => { const st = document.querySelector('.stop-stage'); if (!st) { clearInterval(t); res(); return } if (st.getAttribute('data-go') === 'true') (document.querySelector('[data-testid=stop-btn]') as HTMLElement).click() }, 25) }))
    await page.getByRole('button', { name: 'Начать', exact: true }).click()
    await page.getByTestId('howto').getByRole('button', { name: 'Понятно' }).click()
    await page.getByTestId('rulefind').waitFor()
    await shot('rulefind')
    for (const c of await page.locator('[data-target="1"]').all()) await c.click()
    await shot('rulefind-picked')
    await page.getByRole('button', { name: 'Готово' }).click()
    await page.getByRole('button', { name: 'Начать', exact: true }).click()
    await page.getByTestId('howto').getByRole('button', { name: 'Понятно' }).click()
    await page.locator('[data-testid=back][data-answer]').waitFor()
    await shot('back')
    for (const ok of [true, false, false]) {
      const el = page.locator('[data-testid=back][data-answer]')
      await el.waitFor({ timeout: 15000 })
      const seq = ((await el.getAttribute('data-answer')) as string).split(',').map(Number)
      if (ok) for (const d of seq) await page.locator(`[data-digit="${d}"]`).click()
      else await page.locator(`[data-digit="${(seq[0]! + 1) % 10}"]`).click()
      await expect(el).toHaveCount(0)
    }
    await page.getByTestId('probe-summary').waitFor()
    await shot('probe-summary')
    await page.getByRole('button', { name: 'Готово' }).click()
    await page.evaluate(() => {
      window.mindloop!.loadDemo()
      window.mindloop!.inject({ probes: [
        { date: '2026-12-07', index: 0, stop: { acc: 86, rt: 540, hits: 40, misses: 5, falseAlarms: 5, total: 70 }, rulefind: { acc: 70, secs: 24, hits: 18, falsePicks: 2, missed: 7, targets: 25, boards: 5 }, back: { span: 5, tries: 7 } },
        { date: '2027-01-04', index: 1, stop: { acc: 91, rt: 505, hits: 40, misses: 5, falseAlarms: 5, total: 70 }, rulefind: { acc: 78, secs: 21, hits: 18, falsePicks: 2, missed: 7, targets: 25, boards: 5 }, back: { span: 6, tries: 8 } }],
      training: { levels: { find: 8, shift: 3, next: 5, order: 4, palace: 4 }, acc: {}, trials: {}, fitNo: {}, days: [1, 3, 6], done: [], short: [], lastPlan: [], session: null,
        blocks: [{ date: '2027-01-05', task: 'find', level: 4, correct: 8, total: 10 }, { date: '2027-02-08', task: 'find', level: 7, correct: 9, total: 10 }, { date: '2027-02-08', task: 'shift', level: 4, correct: 15, total: 20 }] } })
    })
    await page.getByRole('button', { name: 'Мой путь' }).click()
    await shot('path-top')
    await page.getByTestId('path-more').click()
    await page.getByTestId('path-probe').scrollIntoViewIfNeeded()
    await page.evaluate(() => document.querySelector('[data-testid=path-probe]')!.scrollIntoView())
    await shot('path-probe')
    await ctx.close()
  })
}
