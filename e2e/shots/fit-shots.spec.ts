import { mkdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { open } from '../helpers.ts'
import { answerSet, withProbe } from '../trainhelpers.ts'

const DIR = 'screenshots'
mkdirSync(DIR, { recursive: true })
const D = '2026-12-21'
const seenHowTo = { find: true, blink: true, count: true, shift: true, next: true, order: true, palace: true, capsule: true }

// Снимки версии 1.1: подбор уровня, проба в тренировке, «Итоги теста», «Мой путь» со сложенными графиками, Копилка.
for (const [w, h, dark] of [[360, 640, false], [390, 844, true]] as const) {
  const setup = async (browser: import('@playwright/test').Browser) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    const shot = async (n: string, fullPage = false) => { await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0)); await page.screenshot({ path: `${DIR}/${w}x${h}${dark ? '-dark' : ''}-v11-${n}.png`, fullPage }) }
    const inject = (p: Record<string, unknown>) => page.evaluate((x) => window.mindloop!.inject(x as never), p)
    return { ctx, page, shot, inject }
  }
  const base = { acc: {}, trials: {}, fitNo: {}, days: [1, 3, 6], done: [], short: [], lastPlan: [], session: null, probe: null }

  test(`снимки подбора ${w}x${h}`, async ({ browser }) => {
    const { ctx, page, shot, inject } = await setup(browser)
    await open(page, D, '&plan=count,blink')
    await withProbe(page)
    const log = [{ task: 'count', correct: 20, total: 20, from: 4, to: 6 }]
    const blocks = ['count', 'blink'].flatMap((task) => (task === 'count' ? [4, 5] : [4]).map((level) => ({ date: D, task, level, correct: 10, total: 10 })))
    await inject({ seenHowTo, training: { ...base, levels: { count: 6, blink: 5, next: 14, find: 5 }, blocks, session: { kind: 'train', id: 'x', startedOn: D, seed: 'x', plan: ['count', 'blink'], format: 'short', block: 1, set: 1, done: 9, correct: 9, blockFrom: 4, blockCorrect: 10, blockTotal: 10, log, partial: {} } } })
    await page.getByTestId('train-start').click()
    await answerSet(page, 'blink', 1)
    await expect(page.getByTestId('fit-offer')).toBeVisible()
    await shot('offer')
    await page.getByRole('button', { name: 'Подобрать уровни' }).click()
    await shot('fit-pick')
    for (const id of ['count', 'blink']) if ((await page.locator(`[data-task="${id}"]`).getAttribute('aria-pressed')) !== 'true') await page.locator(`[data-task="${id}"]`).click()
    await page.getByRole('button', { name: 'Начать подбор' }).click()
    await page.locator('.opts2 button:enabled').first().waitFor()
    await shot('fit-count')
    await answerSet(page, 'count', 8)
    await expect(page.getByTestId('fit-ready')).toBeVisible()
    await shot('fit-ready')
    await page.getByRole('button', { name: 'Начать', exact: true }).click()
    await page.waitForFunction(() => !!window.mindloop?.blinkTarget, null, { timeout: 15_000 })
    const b = (await page.locator('[data-testid=stage] canvas').boundingBox())!
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
    await page.waitForTimeout(150)
    await shot('fit-blink')
    await answerSet(page, 'blink', 8)
    await expect(page.getByTestId('fit-result')).toBeVisible()
    await shot('fit-result')
    await page.getByRole('button', { name: 'Попробовать в тренировке' }).click()
    await shot('fit-trial')
    await page.getByRole('button', { name: 'Выйти' }).click()
    await page.getByTestId('train-start').click()
    await shot('choose')
    await ctx.close()
  })

  test(`снимки итогов теста ${w}x${h}`, async ({ browser }) => {
    const { ctx, page, shot, inject } = await setup(browser)
    await open(page, D)
    await page.getByRole('button', { name: 'Мой путь' }).click()
    await shot('path')
    await page.getByTestId('pilot-open').click()
    await shot('pilot-off')
    await page.getByRole('button', { name: 'Начать 14 дней' }).click()
    await page.waitForTimeout(500) // полсекунды экран не принимает второе касание
    await shot('pilot-day1')
    const p = {
      start: '2026-12-07', last: D, over: true, days: [1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 0, 0, 0], calls: { started: 7, answered: 7, done: 6 }, stop: 'done',
      caps: { made: 6, none: 1, due: 5, opened: 5, nextDay: 4, done: 4, built: 7, hinted: 3, missed: 2, asked: 4 }, week: [2, 3, 4], first: { made: 1, due: 2, ready: true, open: 2, done: 2 },
      fit: { started: 2, done: 2, taken: 2, dropped: 0, low: 0, mid: 1, high: 0, all: 1 }, short: { started: 3, done: 2, early: 1 }, full: { started: 1, done: 1, early: 0 }, review: { started: 2, done: 1 },
      later: [0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], piggy: { secs: 390, runs: 3 },
    }
    await inject({ pilot: p })
    await shot('pilot-over')
    await page.getByRole('button', { name: /Как прошли две недели/ }).click()
    await shot('pilot-more', true)
    await page.getByRole('button', { name: 'Подготовить сообщение' }).click()
    await page.getByRole('button', { name: 'Сам', exact: true }).click()
    await shot('pilot-ask', true)
    await page.getByRole('button', { name: 'Посмотреть текст' }).click()
    await shot('pilot-text', true)
    await open(page, D)
    await inject({ piggy: { sets: ['words'], day: '', newDone: 0, revDone: 0, revOk: 0 }, cards: [{ id: 'w:apple', set: 'words', box: 2, due: D, seen: 2, last: '2026-12-10' }] })
    await page.getByTestId('piggy-open').click()
    await page.getByTestId('piggy-counts').waitFor()
    await shot('piggy')
    await ctx.close()
  })
}
