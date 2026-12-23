import { expect, test } from '@playwright/test'
import { answerBlink, checkScreen, findTaken, open, playDay, watchErrors } from './helpers.ts'

// Версия 1.7.1: «Сыграть ещё» после вызова дня — новые задания, а в сохранении ничего не меняется.
const D = '2026-12-23'

test('после вызова можно играть ещё сколько угодно: задания новые, день и серия прежние', async ({ page }) => {
  test.setTimeout(90_000)
  const errors = watchErrors(page)
  await open(page, D)
  await playDay(page, D)
  const save = () => page.evaluate(() => { const { days, training, misses, progress, capsule } = window.mindloop!.save(); return JSON.stringify({ days, training, misses, progress, capsule }) })
  const before = await save()
  // две кнопки итога стоят ровно
  const [share, again] = [await page.getByRole('button', { name: 'Поделиться результатом' }).boundingBox(), await page.getByTestId('again').boundingBox()]
  expect([again!.y, again!.height, again!.width]).toEqual([share!.y, share!.height, share!.width])
  await page.getByTestId('again').click()
  const firsts: string[] = []
  for (let game = 0; game < 2; game++) {
    const grid = page.locator('[data-testid=find-grid][data-answer]')
    for (let k = 0; k < 6; k++) {
      await grid.waitFor({ timeout: 15_000 })
      await grid.locator('button').nth(Number(await grid.getAttribute('data-answer'))).click()
      await findTaken(page, k + 1)
    }
    for (let k = 0; k < 8; k++) await answerBlink(page)
    const expr = page.getByTestId('expr')
    for (let k = 1; k <= 6; k++) {
      await expect(page.locator('.task-n')).toHaveText(`${k} из 6`)
      const text = (await expr.textContent()) ?? ''
      if (k === 1) firsts.push(text)
      await page.locator('.opts2 button:enabled').first().click()
    }
    await expect(page.getByTestId('again-result')).toContainText('из 20')
    await checkScreen(page)
    expect(await save()).toBe(before)
    if (game === 0) await page.getByRole('button', { name: 'Ещё раз' }).click()
  }
  expect(firsts).toHaveLength(2)
  expect(firsts[0]).not.toBe(firsts[1])
  await page.getByRole('button', { name: 'На главный экран' }).click()
  await expect(page.getByTestId('summary')).toBeVisible()
  expect(errors).toEqual([])
})

test('«Где мигнуло»: кнопки с подписями и только когда нужны; дальше образец кольца', async ({ page }) => {
  await open(page, D)
  await playDay(page, D)
  await page.evaluate((d) => window.mindloop!.inject({ days: {}, progress: { v: 2, date: d, hadYesterday: false, n: 2, done: 0, correct: 0, tasks: { find: { correct: 6, total: 6 } }, yesterday: null } } as never), D)
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await expect(page.locator('.blink-key')).toHaveText('Поймай знак в центре и кольцо')
  await expect(page.locator('.blink-signs')).toHaveCount(0)
  await page.getByRole('button', { name: 'Плюс' }).click()
  await expect(page.getByRole('button', { name: 'Крест' })).toHaveCount(0)
  await expect(page.locator('.blink-key')).toHaveText('Нажми на его место')
})

test('«Что нового»: видит тот, кто играл раньше, и один раз', async ({ page }) => {
  await open(page, '2026-12-23', '&news=1&persist=1')
  await expect(page.getByTestId('whats-new')).toHaveCount(0) // новичок
  await page.evaluate(() => window.mindloop!.loadDemo())
  await page.getByTestId('whats-new').getByRole('button', { name: 'Понятно' }).click()
  await expect(page.getByTestId('whats-new')).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('streak')).toBeVisible()
  await expect(page.getByTestId('whats-new')).toHaveCount(0)
})

test('настройки: написать о проблеме и включить напоминания; без связи текст не пропадает', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, D, '&net=mock&persist=1')
  await page.getByTestId('settings-open').click()
  await page.getByTestId('set-remind').click()
  await expect(page.getByTestId('set-remind')).toHaveAttribute('aria-checked', 'true')
  await page.evaluate(() => window.mindloop!.net!.offline(true))
  await page.getByTestId('set-report').click()
  const box = page.getByTestId('report-dialog')
  await expect(box.getByRole('button', { name: 'Отправить' })).toBeDisabled()
  await box.getByRole('textbox').fill('Не понял правило')
  await box.getByRole('button', { name: 'Отправить' }).click()
  await expect(box.getByRole('alert')).toContainText('нет связи')
  await expect(box.getByRole('textbox')).toHaveValue('Не понял правило')
  await page.evaluate(() => window.mindloop!.net!.offline(false))
  await box.getByRole('button', { name: 'Отправить' }).click()
  await expect(box).toContainText('Сообщение дошло')
  await box.getByRole('button', { name: 'Закрыть' }).click()
  await checkScreen(page)
  expect(await page.evaluate(() => window.mindloop!.net!.log)).toEqual(expect.arrayContaining(['remind:on', 'mindloop_report']))
  await page.reload()
  await page.getByTestId('settings-open').click()
  await expect(page.getByTestId('set-remind')).toHaveAttribute('aria-checked', 'true')
  await page.getByTestId('set-remind').click()
  await expect(page.getByTestId('set-remind')).toHaveAttribute('aria-checked', 'false')
  expect(errors).toEqual([])
})
