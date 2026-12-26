// «Mindloop Плюс»: пока продажи выключены, его нигде нет; куплен — прошлые вызовы, «Флаги» и щит серии.
import { expect, test, type Page } from '@playwright/test'
import { answerBlink, checkScreen, findTaken, open, plain, watchErrors } from './helpers.ts'

const D = '2026-12-29'
const NET = '&net=mock'
const day = (date: string) => ({ date, memorized: false, yesterday: null, blinkGen: 2, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 6, total: 8 }, count: { correct: 3, total: 6 } } })
const played = (...d: string[]) => ({ days: Object.fromEntries(d.map((x) => [x, day(x)])) })
const inject = (page: Page, p: object) => page.evaluate((x) => window.mindloop!.inject(x as never), p)
const save = (page: Page) => page.evaluate(() => window.mindloop!.save())

test('продажи выключены: Плюса нет, щит не работает; первые три вызова Плюс не предлагаем', async ({ page }) => {
  await open(page, D, NET)
  await inject(page, played('2026-12-26', '2026-12-27'))
  await expect(page.getByTestId('train-when')).toBeVisible()
  await expect(page.getByTestId('plus-open')).toHaveCount(0)
  expect((await save(page)).shields).toEqual([])
  await open(page, D, `${NET}&plus=on`)
  await inject(page, played('2026-12-27', '2026-12-28'))
  await expect(page.getByTestId('train-when')).toBeVisible()
  await expect(page.getByTestId('plus-open')).toHaveCount(0)
})

for (const [w, h] of [[375, 667], [320, 568]] as const) {
  test(`покупка на ${w}×${h}: цены видны, после оплаты Плюс открыт и щит спасает вчерашний пропуск`, async ({ page }) => {
    const errors = watchErrors(page)
    await page.setViewportSize({ width: w, height: h })
    await open(page, D, `${NET}&plus=on`)
    await inject(page, played('2026-12-25', '2026-12-26', '2026-12-27'))
    await expect(page.getByTestId('streak')).toContainText('Прошлая серия')
    await page.getByTestId('plus-open').click()
    expect(plain(await page.getByTestId('buy-forever').textContent())).toBe('Навсегда · 500 звёзд')
    expect(plain(await page.getByTestId('buy-month').textContent())).toBe('На 30 дней · 100 звёзд')
    await checkScreen(page)
    await page.getByTestId('buy-thanks').click()
    await expect(page.getByTestId('plus')).toHaveAttribute('data-plus', 'false') // «спасибо» ничего не открывает
    await page.getByTestId('buy-forever').click()
    await expect(page.getByTestId('plus')).toHaveAttribute('data-plus', 'true')
    await expect(page.getByTestId('buy-forever')).toHaveCount(0)
    await expect(page.getByTestId('plus-shield')).toContainText('Уже сработал')
    await checkScreen(page)
    expect((await save(page)).shields).toEqual(['2026-12-28'])
    await page.getByRole('button', { name: 'Назад' }).click()
    expect(plain(await page.getByTestId('streak').textContent())).toBe('Серия: 3 дня')
    await expect(page.getByTestId('shield-note')).toBeVisible()
    await checkScreen(page)
    expect(errors).toEqual([])
  })
}

test('последний оплаченный день ещё работает, на следующий Плюс закрывается', async ({ page }) => {
  await open(page, D, `${NET}&plus=month`)
  await inject(page, played('2026-12-28'))
  await page.getByTestId('plus-open').click()
  await expect(page.getByTestId('plus-until')).toContainText('29 декабря')
  await page.evaluate(() => window.mindloop!.setDate('2026-12-30'))
  await expect(page.getByTestId('plus')).toHaveAttribute('data-plus', 'false')
})

test('прошлый вызов: те же задания, что были в тот день; серия и день не меняются, счёт запоминается', async ({ page }) => {
  test.setTimeout(90_000)
  const errors = watchErrors(page)
  const firstGrid = async () => { const g = page.locator('[data-testid=find-grid][data-answer]'); await g.waitFor({ timeout: 15_000 }); return `${await g.getAttribute('data-answer')}|${await g.innerHTML()}` }
  await open(page, '2026-12-20')
  await page.evaluate(() => window.mindloop!.inject({ seenHowTo: { find: true, blink: true, count: true } }))
  await page.getByRole('button', { name: 'Играть', exact: true }).click()
  const then = await firstGrid()

  await open(page, D, `${NET}&plus=mine`)
  await inject(page, played('2026-12-28'))
  await page.getByTestId('plus-open').click()
  await page.getByTestId('plus-past').click()
  await expect(page.getByTestId('past-2026-12-28')).toContainText('14 из 20')
  await expect(page.getByTestId('past-2026-12-20')).toContainText('Не сыгран')
  await checkScreen(page)
  const before = await save(page)
  await page.getByTestId('past-2026-12-20').click()
  expect(await firstGrid()).toBe(then)
  const grid = page.locator('[data-testid=find-grid][data-answer]')
  for (let k = 0; k < 6; k++) {
    await grid.waitFor({ timeout: 15_000 })
    await grid.locator('button').nth(Number(await grid.getAttribute('data-answer'))).click()
    await findTaken(page, k + 1)
  }
  for (let k = 0; k < 8; k++) await answerBlink(page)
  for (let k = 1; k <= 6; k++) {
    await expect(page.locator('.task-n')).toHaveText(`${k} из 6`)
    await page.locator('.opts2 button:enabled').first().click()
  }
  await expect(page.getByTestId('again-result')).toContainText('Вызов за 20')
  await checkScreen(page)
  await page.getByRole('button', { name: 'К прошлым вызовам' }).click()
  await expect(page.getByTestId('past-2026-12-20')).toContainText('Без зачёта')
  const after = await save(page)
  expect(after.past['2026-12-20']?.total).toBe(20)
  expect({ ...after, past: {} }).toEqual({ ...before, past: {} })
  expect(errors).toEqual([])
})

for (const [w, h] of [[375, 667], [320, 568]] as const) {
  test(`«Флаги» на ${w}×${h}: круг из 10, кнопки не прыгают, ошибка возвращается первой`, async ({ page }) => {
    const errors = watchErrors(page)
    await page.setViewportSize({ width: w, height: h })
    await open(page, D, `${NET}&plus=mine`)
    await inject(page, played('2026-12-28'))
    await page.getByTestId('plus-open').click()
    await page.getByTestId('plus-flags').click()
    const card = page.getByTestId('flag-card')
    const opts = page.getByTestId('flag-options').getByRole('button')
    let missed = ''
    for (let k = 1; k <= 10; k++) {
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(`Флаг.${k}.из.10`))
      await expect(opts).toHaveCount(4)
      if (k === 1) await checkScreen(page)
      const was = await opts.first().boundingBox()
      const iso = (await card.getAttribute('data-iso')) ?? ''
      await opts.first().click()
      if (!missed && !(await opts.first().getAttribute('class'))?.includes('good')) missed = iso
      expect(await opts.first().boundingBox()).toEqual(was)
      const next = (await page.getByTestId('flag-next').boundingBox())!
      expect(next.y + next.height).toBeLessThanOrEqual(h)
      await page.getByTestId('flag-next').click()
    }
    await expect(page.getByTestId('flags-done')).toContainText('из 10')
    await checkScreen(page)
    await page.getByTestId('flags-again').click()
    if (missed) await expect(card).toHaveAttribute('data-iso', missed)
    expect(errors).toEqual([])
  })
}
