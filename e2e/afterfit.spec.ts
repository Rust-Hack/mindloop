// После подбора первым идёт принятое задание. План Mindloop 1.3, раздел 1.
import { expect, test, type Page } from '@playwright/test'
import { checkScreen, open, watchErrors } from './helpers.ts'
import { answerSet, startBlock, withProbe } from './trainhelpers.ts'

const D = '2026-12-22'
const saved = (page: Page) => page.evaluate(() => window.mindloop!.save())
const inject = (page: Page, p: Record<string, unknown>) => page.evaluate((x) => window.mindloop!.inject(x as never), p)
const seenHowTo = { find: true, blink: true, count: true, shift: true, next: true, order: true, palace: true, capsule: true }
const six = { count: 6, blink: 6, next: 6, find: 6, shift: 6, order: 6 }
const training = (over: Record<string, unknown> = {}) => ({ levels: six, acc: {}, trials: {}, fitNo: {}, blocks: [], days: [1, 3, 6], done: [], short: [], lastPlan: [], session: null, probe: null, ...over })
const result = (page: Page) => page.getByTestId('fit-result')
const start = (page: Page) => page.getByRole('button', { name: 'Начать', exact: true }).click()
const skip = (page: Page) => page.getByRole('button', { name: 'Пропустить задание' }).click()
const go = (page: Page) => page.getByRole('button', { name: 'Попробовать в тренировке' }).click()

async function prepare(page: Page, extra = '', over: Record<string, unknown> = {}) {
  await open(page, D, extra)
  await withProbe(page)
  await inject(page, { training: training(over), seenHowTo })
}
async function pick(page: Page, ids: string[]) {
  await page.getByTestId('train-start').click()
  await page.getByTestId('fit-open').click()
  for (const id of ids) await page.getByTestId('fit-pick').locator(`[data-task="${id}"]`).click()
  await page.getByRole('button', { name: 'Начать подбор' }).click()
}
/** Первым идёт «Счёт» на 15, сохранён 6; второе — не из той же группы и не пропущенное. */
async function countFirst(page: Page, skipped = '') {
  await expect(page.getByTestId('fit-trial')).toContainText('Пробуем уровень 15')
  await expect(page.getByTestId('block-intro').getByRole('heading', { level: 2 })).toHaveText('Счёт на лету')
  const plan = await page.getByTestId('plan').locator('li span').allTextContents()
  expect(plan).toHaveLength(2)
  expect(plan[0]).toBe('1. Счёт на лету')
  expect(plan[1]).not.toMatch(/Счёт на лету|Что дальше/)
  if (skipped) expect(plan.join()).not.toContain(skipped)
  const t = (await saved(page)).training
  expect(t.levels['count']).toBe(6)
  expect(t.trials['count']).toMatchObject({ q: 15, s: 6 })
  return plan
}

test('взял одно задание и принял 15 — оно первое', async ({ page }) => {
  await prepare(page)
  await pick(page, ['count'])
  await answerSet(page, 'count', 8)
  await expect(page.getByTestId('fit-next-text')).toHaveText('Сначала — «Счёт на лету». Пробуем уровень 15. Твой уровень 6 сохранён.')
  await go(page)
  await countFirst(page)
})

for (const [id, name] of [['blink', 'Где мигнуло'], ['next', 'Что дальше']] as const) {
  test(`«${name}» пропустил, счёт принял — первым счёт, пропущенного в плане нет`, async ({ page }) => {
    await prepare(page)
    await pick(page, [id, 'count'])
    await skip(page)
    await start(page)
    await answerSet(page, 'count', 8)
    await go(page)
    await countFirst(page, name)
  })
}

test('обратный порядок: счёт принял, второе пропустил', async ({ page }) => {
  await prepare(page)
  await pick(page, ['count', 'blink'])
  await answerSet(page, 'count', 8)
  await start(page)
  await skip(page)
  await go(page)
  await countFirst(page, 'Где мигнуло')
})

test('первое не успел, второе принял; потом повторил первое отдельно — снова оба, и выбираем, с чего начать', async ({ page }) => {
  test.setTimeout(60_000)
  await prepare(page, '&fit=7')
  await pick(page, ['next', 'count'])
  await expect(page.getByTestId('fit-ready')).toBeVisible({ timeout: 12_000 })
  await start(page)
  await answerSet(page, 'count', 8)
  await expect(page.getByTestId('fit-next')).toContainText('Мало ответов')
  await expect(page.getByTestId('fit-next-text')).toContainText('Сначала — «Счёт на лету».')
  await page.getByRole('button', { name: 'Повторить отдельно' }).click()
  await answerSet(page, 'next', 8)
  await expect(page.getByTestId('fit-lead')).toContainText('С чего начнём?')
  await page.getByTestId('fit-lead').getByRole('button', { name: /Счёт на лету/ }).click()
  await go(page)
  await countFirst(page)
  expect(Object.keys((await saved(page)).training.trials).sort()).toEqual(['count', 'next'])
})

test('оба из одной группы: по умолчанию первое из выбранных, второй уровень ждёт', async ({ page }) => {
  await prepare(page)
  await pick(page, ['next', 'count'])
  await answerSet(page, 'next', 8)
  await start(page)
  await answerSet(page, 'count', 8)
  const lead = page.getByTestId('fit-lead')
  await expect(lead.getByRole('button').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(lead.getByRole('button').first()).toContainText('Что дальше')
  await expect(page.getByTestId('fit-next-text')).toContainText('Второй уровень сохраним до следующей встречи с заданием.')
  // сняли галочку с первого — выбирать уже не из чего, первым идёт принятое
  await page.getByTestId('fit-next').click()
  await expect(lead).toHaveCount(0)
  await go(page)
  await countFirst(page)
})

test('снял обе галочки — «К тренировке»: занятия нет и в сохранении ничего не поменялось', async ({ page }) => {
  await prepare(page)
  const before = await saved(page)
  await pick(page, ['count'])
  await answerSet(page, 'count', 8)
  await page.getByTestId('fit-count').click()
  await page.getByRole('button', { name: 'К тренировке' }).click()
  await expect(page.getByTestId('train-choose')).toBeVisible()
  expect(await saved(page)).toEqual(before)
})

test('старая проба, а подбор оставил прежний уровень: прямо спрашиваем, снимать ли', async ({ page }) => {
  await prepare(page, '', { trials: { count: { q: 15, s: 6, gen: 2 } } })
  await pick(page, ['count'])
  await answerSet(page, 'count', 4, true)
  await answerSet(page, 'count', 4, true)
  await expect(page.getByTestId('fit-count')).toContainText('Снять пробу уровня 15?')
  await page.getByRole('button', { name: 'Оставить как было' }).click()
  expect((await saved(page)).training.trials).toEqual({ count: { q: 15, s: 6, gen: 2 } })
  await page.getByTestId('fit-open').click()
  await page.getByTestId('fit-pick').locator('[data-task="count"]').click()
  await page.getByRole('button', { name: 'Начать подбор' }).click()
  await answerSet(page, 'count', 8, true)
  await page.getByRole('button', { name: 'Снять пробу', exact: true }).click()
  await expect(page.getByTestId('train-choose')).toBeVisible()
  expect((await saved(page)).training).toMatchObject({ trials: {}, levels: { count: 6 }, session: null })
})

test('из полной тренировки: план прежний; задания в нём нет — уровень ждёт следующего занятия', async ({ page }) => {
  await prepare(page)
  await page.getByTestId('train-start').click()
  await page.getByTestId('format-full').click()
  const rows = page.getByTestId('plan').locator('li span')
  let plan = await rows.allTextContents()
  // убираем счёт из плана, если он там
  const at = plan.findIndex((x) => x.includes('Счёт на лету'))
  if (at >= 0) { await page.getByTestId('plan').getByRole('button', { name: /Заменить/ }).nth(at).click(); plan = await rows.allTextContents() }
  await page.getByTestId('fit-plan').click()
  await page.getByTestId('fit-pick').locator('[data-task="count"]').click()
  await page.getByRole('button', { name: 'Начать подбор' }).click()
  await answerSet(page, 'count', 8)
  await expect(page.getByTestId('fit-next-text')).toHaveText('Уровень 15 сохраним до следующего занятия со счётом.')
  await page.getByRole('button', { name: 'Вернуться к плану' }).click()
  expect(await rows.allTextContents()).toEqual(plan)
  expect((await saved(page)).training.trials).toMatchObject({ count: { q: 15, s: 6 } })
})

test('память телефона полна: выбор остаётся на экране, «Повторить» срабатывает; после первого ответа и перезапуска тот же пример', async ({ page }) => {
  test.setTimeout(60_000)
  const errors = watchErrors(page)
  await prepare(page, '&persist=1')
  await page.evaluate(() => window.mindloop!.setSaved())
  await pick(page, ['blink', 'count'])
  await skip(page)
  await start(page)
  await answerSet(page, 'count', 8)
  await page.evaluate(() => { const w = window as unknown as { put: typeof Storage.prototype.setItem }; w.put = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('полно') } })
  await go(page)
  await expect(result(page)).toContainText('Не удалось сохранить выбор')
  await expect(page.getByTestId('fit-count')).toContainText('пробуем 15')
  await page.evaluate(() => { Storage.prototype.setItem = (window as unknown as { put: typeof Storage.prototype.setItem }).put })
  await page.getByRole('button', { name: 'Повторить', exact: true }).click()
  await countFirst(page, 'Где мигнуло')
  await startBlock(page)
  await answerSet(page, 'count', 1)
  await expect(page.locator('.opts2 button:enabled')).toHaveCount(4)
  const look = async () => ({ expr: await page.getByTestId('expr').textContent(), opts: await page.locator('.opts2 button').allTextContents() })
  const was = await look()
  await page.reload()
  await page.getByTestId('train-start').click()
  await expect(page.getByTestId('level-chip')).toHaveText('Уровень 15 · проба')
  await expect(page.locator('.opts2 button:enabled')).toHaveCount(4)
  expect(await look()).toEqual(was)
  expect((await saved(page)).training.session).toMatchObject({ done: 1, correct: 1 })
  expect(errors).toEqual([])
  await page.evaluate(() => localStorage.clear())
})

test('проба из прошлой версии: варианты изменились — спрашиваем; «Остаться» снимает, «Попробовать» играет на 15', async ({ page }) => {
  await prepare(page, '&plan=count,find', { trials: { count: { q: 15, s: 6 } } })
  await page.getByTestId('train-start').click()
  await page.getByTestId('format-short').click()
  const ask = page.getByTestId('fit-changed')
  await expect(ask).toContainText('Варианты ответа изменились. Попробуем уровень 15?')
  await expect(page.getByRole('button', { name: 'Начать блок' })).toHaveCount(0)
  await checkScreen(page)
  await ask.getByRole('button', { name: 'Попробовать 15' }).click()
  await expect(ask).toHaveCount(0)
  await expect(page.getByTestId('fit-trial')).toContainText('Пробуем уровень 15')
  expect((await saved(page)).training.trials).toMatchObject({ count: { q: 15, s: 6, gen: 2 } })
  await inject(page, { training: training({ trials: { count: { q: 15, s: 6 } } }) })
  await page.getByRole('button', { name: 'Выйти' }).click()
  await inject(page, { training: training({ trials: { count: { q: 15, s: 6 } } }) })
  await page.getByTestId('train-start').click()
  await page.getByTestId('format-short').click()
  await ask.getByRole('button', { name: 'Остаться на 6' }).click()
  await expect(page.getByTestId('block-intro')).toContainText('Твой уровень в этом задании: 6 из 20')
  expect((await saved(page)).training.trials).toEqual({})
})

for (const [w, h] of [[360, 640], [390, 844]] as const) for (const scheme of ['light', 'dark'] as const) {
  test(`выбор первого задания на ${w}×${h}, ${scheme === 'light' ? 'светлая' : 'тёмная'}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await page.setViewportSize({ width: w, height: h })
    await prepare(page)
    await pick(page, ['next', 'count'])
    await answerSet(page, 'next', 8)
    await start(page)
    await answerSet(page, 'count', 8)
    await expect(page.getByTestId('fit-lead')).toBeVisible()
    await checkScreen(page)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lead-${w}-${scheme}.png`, fullPage: true })
  })
}
