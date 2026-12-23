import { mkdirSync } from 'node:fs'
import { test } from '@playwright/test'
import { open } from '../helpers.ts'
import { GLYPH_ROW } from '../trainhelpers.ts'

const DIR = 'screenshots'
mkdirSync(DIR, { recursive: true })
const D = '2026-12-21'

// Снимки версии 1.0, этап 3: итог с подсказкой, разбор ошибки, выбор занятия, проба, Копилка, «Мой путь».
for (const [w, h, dark] of [[360, 640, false], [390, 844, true]] as const) {
  test(`снимки разбора и короткой ${w}x${h}${dark ? ' тёмная' : ''}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    const shot = async (n: string, fullPage = false) => { await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0)); await page.screenshot({ path: `${DIR}/${w}x${h}${dark ? '-dark' : ''}-v10-${n}.png`, fullPage }) }
    await open(page, D)
    await page.getByRole('button', { name: 'Играть' }).click()
    await page.getByRole('button', { name: 'Сначала попробовать' }).click()
    await shot('try')
    await page.getByRole('button', { name: 'Запомнил, прячь' }).click()
    const a = Number(await page.locator('.find-grid').getAttribute('data-answer'))
    await page.locator('.find-grid button').nth((a + 1) % 9).click()
    await shot('try-wrong')
    await open(page, D, '&choice=1')
    await page.evaluate((d) => {
      const due = Array.from({ length: 33 }, (_, i) => ({ id: ['c:by', 'c:fr'][i] ?? `w:x${i}`, set: i < 2 ? 'countries' : 'words', box: 2, due: '2026-12-10', seen: 2, last: '2026-12-03', pick: i % 2 }))
      window.mindloop!.inject({
        days: { [d]: { date: d, memorized: false, yesterday: null, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 7, total: 8 }, count: { correct: 4, total: 6 } } } },
        misses: [{ id: 'm', date: d, from: 'day', level: 8, late: true, picked: null, count: { terms: [37, 8, 5], ops: ['+', '−'], answer: 40, options: [40, 42, 39, 41] } }],
        piggy: { sets: ['words', 'countries'], day: '', newDone: 0, revDone: 0, revOk: 0 }, cards: due,
      })
    }, D)
    await shot('summary')
    await page.getByTestId('review-start').click()
    await shot('review')
    await page.getByRole('button', { name: 'Попробовать похожий' }).click()
    const ans = await page.getByTestId('review-q').getAttribute('data-answer')
    await page.locator(`[data-option]:not([data-option="${ans}"])`).first().click()
    await shot('review-wrong')
    for (let k = 0; k < 3; k++) {
      await page.getByRole('button', { name: k === 2 ? 'Итог' : 'Дальше' }).click()
      if (k < 2) await page.locator('[data-option]').first().click()
    }
    await shot('review-done')
    await page.getByRole('button', { name: 'К итогу' }).click()
    await page.getByTestId('piggy-open').click()
    await page.getByTestId('piggy-counts').waitFor()
    await shot('piggy-hub')
    await page.getByTestId('piggy-start').click()
    await page.getByTestId('piggy-card').waitFor()
    const n = await page.getByTestId('piggy-options').count()
    if (n) { await page.getByTestId('piggy-options').getByRole('button').filter({ hasText: /^(Минск|Париж)$/ }).first().click(); await shot('piggy-right') }
    await page.getByRole('button', { name: 'Выйти' }).click()
    if (await page.getByTestId('exit-dialog').count()) await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти', exact: true }).click()
    await page.getByRole('button', { name: 'Назад' }).click()
    await page.getByRole('button', { name: 'Мой путь' }).click()
    await shot('path', true)
    await page.getByRole('button', { name: 'Назад' }).click()
    await page.evaluate((d) => window.mindloop!.inject({ misses: [{ id: 'm', date: d, from: 'day', level: 8, late: false, picked: '42', count: { terms: [37, 8, 5], ops: ['+', '−'], answer: 40, options: [40, 42, 39, 41] } }] }), D)
    await page.getByTestId('train-start').click()
    await shot('train-choose')
    await page.getByTestId('format-short').click()
    await shot('short-plan')
    await page.getByRole('button', { name: 'Выйти' }).click()
    await page.evaluate(([d, next]) => window.mindloop!.inject({ misses: [{ id: 'g', date: d, from: 'train', level: 16, late: false, picked: next.options.find((o) => o !== next.answer), next }] }), [D, GLYPH_ROW] as const)
    await page.getByTestId('train-start').click()
    await page.getByTestId('review-start').click()
    await shot('review-row')
    await page.getByRole('button', { name: 'Попробовать похожий' }).click()
    const g = await page.getByTestId('review-q').getAttribute('data-answer')
    await page.locator(`[data-option]:not([data-option="${g}"])`).first().click()
    await shot('review-row-wrong')
    await ctx.close()
  })
}
