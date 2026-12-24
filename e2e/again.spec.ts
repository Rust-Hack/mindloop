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
  await expect.poll(() => page.evaluate(() => window.mindloop!.net?.log), 'ничего не изменилось: сервер спросили один раз, из „Настроек“').toEqual(['remind:state'])
  await page.getByTestId('set-remind').click()
  await expect(page.getByTestId('set-remind')).toHaveAttribute('aria-checked', 'false')
  expect(errors).toEqual([])
})

test('новичок: напоминания включены сразу; выключил — сами больше не включаются, даже с чистого листа', async ({ page }) => {
  await page.goto(`./?test=1&date=${D}&welcome=1&net=mock&persist=1`)
  await expect(page.getByTestId('welcome')).toContainText('Бот напомнит вечером')
  await page.getByRole('button', { name: 'Сначала осмотреться' }).click()
  await page.getByTestId('settings-open').click()
  const row = page.getByTestId('set-remind')
  await expect(row).toHaveAttribute('aria-checked', 'true')
  await row.click()
  await expect(row).toHaveAttribute('aria-checked', 'false')
  await page.reload()
  await page.getByTestId('settings-open').click()
  await expect(row).toHaveAttribute('aria-checked', 'false')
  await page.getByTestId('erase').click()
  await page.getByTestId('erase-yes').click()
  await page.getByRole('button', { name: 'Сначала осмотреться' }).click()
  await page.getByTestId('settings-open').click()
  await expect(row).toHaveAttribute('aria-checked', 'false')
})

test('старый игрок: напоминания сами не включаются', async ({ page }) => {
  await open(page, D, '&net=mock&persist=1')
  await page.evaluate(() => window.mindloop!.loadDemo())
  await page.reload()
  await page.getByTestId('settings-open').click()
  await expect(page.getByTestId('set-remind')).toHaveAttribute('aria-checked', 'false')
})

test('нажатие не двигает и не меняет размер кнопок и строк', async ({ page }) => {
  await open(page, D, '&net=mock')
  await page.evaluate(() => window.mindloop!.loadDemo())
  const boxes = () => page.evaluate(() => [...document.querySelectorAll('button, h1, h2, img')].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join() }))
  const still = async (n: number) => {
    for (let i = 0; i < n; i++) {
      const b = page.locator('main button:enabled').nth(i)
      await b.scrollIntoViewIfNeeded()
      const was = await boxes()
      await b.hover(); await page.mouse.down(); await page.waitForTimeout(150)
      expect(await boxes()).toEqual(was)
      await page.mouse.move(1, 1); await page.mouse.up()
    }
  }
  await still(await page.locator('main button:enabled').count())
  await page.getByTestId('settings-open').click()
  const was = await boxes()
  await page.getByTestId('set-remind').click()
  await expect(page.getByText('Готово. Напомню вечером')).toBeVisible()
  expect(await boxes()).toEqual(was)
})

test('«Копилка»: набор остаётся под пальцем, карточка не меняет размер и место', async ({ page }) => {
  await open(page, D)
  await page.getByText('Копилка').first().click()
  const top = async (id: string) => Math.round((await page.getByTestId(id).boundingBox())!.y)
  const was = await top('set-words')
  await page.getByTestId('set-words').click()
  await expect(page.getByTestId('piggy-counts')).toBeVisible()
  expect(await top('set-words')).toBe(was)
  await page.getByTestId('piggy-start').click()
  await page.getByTestId('piggy-memo').click()
  await page.getByTestId('piggy-memo').click()
  const card = await page.getByTestId('piggy-ask').boundingBox()
  const word = await top('piggy-prompt')
  await page.getByTestId('piggy-show').click()
  await expect(page.getByTestId('piggy-self')).toBeVisible()
  expect(await page.getByTestId('piggy-ask').boundingBox()).toEqual(card)
  expect(await top('piggy-prompt')).toBe(word)
})

test('написать о проблеме: случайно закрыл — текст на месте; клавиатура не закрывает кнопку', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await open(page, D, '&net=mock')
  await page.getByTestId('settings-open').click()
  await page.getByTestId('set-report').click()
  const box = page.getByTestId('report-dialog')
  await box.getByRole('textbox').fill('Не понял правило')
  await box.getByRole('button', { name: 'Отмена' }).click()
  await page.getByTestId('set-report').click()
  await expect(box.getByRole('textbox')).toHaveValue('Не понял правило')
  // айфон: клавиатура ложится поверх, видимая часть становится ниже
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => 470 })
    window.visualViewport!.dispatchEvent(new Event('resize'))
  })
  const send = box.getByRole('button', { name: 'Отправить' })
  const b = (await send.boundingBox())!
  expect(b.y + b.height).toBeLessThanOrEqual(470)
  await send.click()
  await expect(box).toContainText('Сообщение дошло')
  await box.getByRole('button', { name: 'Закрыть' }).click()
  await page.getByTestId('set-report').click()
  await expect(box.getByRole('textbox')).toHaveValue('')
})
