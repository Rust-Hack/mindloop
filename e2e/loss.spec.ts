// Выход в неудобный момент: принятый ответ и собранная капсула не теряются и не считаются дважды.
import { expect, test, type Page } from '@playwright/test'
import { flipPairs, open } from './helpers.ts'
import { answerSet, beginTraining, goOn, session, startBlock, withProbe } from './trainhelpers.ts'

const D1 = '2026-12-21'
const D2 = '2026-12-22'
const saved = (page: Page) => page.evaluate(() => window.mindloop!.save())
const inject = (page: Page, p: Record<string, unknown>) => page.evaluate((x) => window.mindloop!.inject(x as never), p)
const PAIRS = [{ word: 'маяк', glyph: 'star-blue' }, { word: 'гриб', glyph: 'circle-green' }, { word: 'пирог', glyph: 'diamond-orange' }]
const capsule = (over: Record<string, unknown> = {}) => ({ id: 'c1', day: D1, madeOn: D1, madeAt: Date.parse(`${D1}T20:00:00+03:00`), pairs: PAIRS, forecast: 2, answers: [], hintNow: false, ...over })
const progress = { v: 2, date: D2, hadYesterday: false, n: 1, done: 0, correct: 0, tasks: { find: { correct: 5, total: 6 } }, yesterday: null }
const seen = { find: true, capsule: true, blink: true, count: true, palace: true }
const verdict = (page: Page) => page.getByTestId('capsule-verdict')

test('вышел на последней паре капсулы, не открыв итог: история и пара на возврат целы, вторая запись не появляется', async ({ page }) => {
  await open(page, D2)
  await inject(page, { capsule: capsule(), progress, seenHowTo: seen })
  await page.getByRole('button', { name: 'Открыть капсулу' }).click()
  for (let k = 0; k < 3; k++) {
    await page.getByRole('button', { name: 'Не помню' }).click()
    await expect(verdict(page)).toBeVisible()
    if (k < 2) await verdict(page).getByRole('button').click()
  }
  const at = await saved(page)
  expect(at.capsules).toHaveLength(1) // записано вместе с последним ответом, ещё до «Итога»
  expect(at.capsules[0]).toMatchObject({ day: D1, built: 0, hinted: 0, missed: 3 })
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('capsule-card').getByRole('button', { name: 'Продолжить вызов' }).click() // «сразу к вызову», мимо итога
  await expect(page.getByTestId('capsule-show')).toBeVisible()
  await flipPairs(page)
  const s = await saved(page)
  expect(s.capsules).toHaveLength(1)
  expect(s.capsule!.day).toBe(D2)
  expect(s.capsule!.pairs.find((p) => p.back)?.word).toBe('маяк') // пара вернулась
})

test('итог законченной капсулы можно открыть позже; повторный вход не добавляет вторую запись', async ({ page }) => {
  await open(page, D2)
  await inject(page, { capsule: capsule() })
  await page.getByRole('button', { name: 'Открыть капсулу' }).click()
  for (let k = 0; k < 3; k++) {
    await page.getByRole('button', { name: 'Не помню' }).click()
    if (k < 2) await verdict(page).getByRole('button').click()
  }
  await page.getByRole('button', { name: 'Выйти' }).click()
  await expect(page.getByTestId('capsule-card')).toContainText('посмотри итог')
  await page.getByRole('button', { name: 'Продолжить капсулу' }).click()
  await expect(page.getByTestId('capsule-line')).toHaveText('Прогноз был — 2. Три пока не получились.')
  await page.getByRole('button', { name: 'На главный экран' }).click()
  const s = await saved(page)
  expect(s.capsules).toHaveLength(1)
  expect(s.capsule).toBeNull()
  expect(s.carry).toMatchObject({ word: 'маяк' })
})

test('капсула из версии 1.0, где все ответы даны, а итог не открыт: перед новой записывается один раз', async ({ page }) => {
  await open(page, D2)
  const answers = [{ glyph: 'star-blue', hinted: false }, { glyph: null, hinted: false }, { glyph: 'diamond-orange', hinted: true }]
  await inject(page, { capsule: capsule({ answers, openedAt: Date.parse(`${D2}T10:00:00+03:00`) }), progress, seenHowTo: seen })
  await page.getByTestId('capsule-card').getByRole('button', { name: 'Продолжить вызов' }).click()
  await expect(page.getByTestId('capsule-show')).toBeVisible()
  const s = await saved(page)
  expect(s.capsules).toHaveLength(1)
  expect(s.capsules[0]).toMatchObject({ openedOn: D2, built: 1, hinted: 1, missed: 1 })
  expect(s.carry).toMatchObject({ word: 'гриб' })
})

test('прошлая капсула ещё рано: на развилке написано время, а не «после вызова»', async ({ page }) => {
  await open(page, D2, '&clock=00:20')
  await inject(page, { capsule: capsule({ madeAt: Date.parse(`${D1}T23:58:00+03:00`) }), progress, seenHowTo: seen })
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await expect(page.getByTestId('capsule-ask')).toContainText('Откроется в 05:58')
  await expect(page.getByTestId('capsule-ask')).not.toContainText('после вызова')
})

test('«Дворец»: вышел сразу после ответа — вопрос не повторяется и ответ не удваивается', async ({ page }) => {
  await open(page, D1, '&plan=palace,count&short=1&speed=0.05')
  await withProbe(page)
  await inject(page, { seenHowTo: seen })
  await beginTraining(page)
  await startBlock(page)
  const q = page.locator('[data-testid=palace-q]')
  const out = async () => { await page.getByRole('button', { name: 'Выйти' }).click(); await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click() }
  await page.locator('[data-testid=palace-q][data-answer]').waitFor({ timeout: 30_000 })
  await expect(q).toContainText('1 из 6. Что было здесь')
  await q.locator('.opt').first().click()
  await out()
  await goOn(page)
  await expect(q).toContainText('2 из 6. Что было здесь')
  await answerSet(page, 'palace', 4)
  await expect(q).toContainText('6 из 6. Что было здесь')
  // Последний вопрос маршрута — и сразу выход. Одним движением: на загруженном маке блок успевал закончиться раньше нажатия.
  await page.evaluate(() => { document.querySelector<HTMLElement>('[data-testid=palace-q] .opt')!.click(); document.querySelector<HTMLElement>('.bar [aria-label="Выйти"]')!.click() })
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
  await goOn(page)
  await expect(page.getByTestId('block-count')).toHaveText('Блок 2 из 2')
  const t = (await saved(page)).training
  expect(t.blocks).toHaveLength(1)
  expect(t.blocks[0]!.total).toBe(6)
  expect(t.acc.palace!.t).toBe(6)
})

test('«Дворец»: вышел на втором месте маршрута — занятие сохранено, маршрут продолжается', async ({ page }) => {
  await open(page, D1, '&plan=palace,count&short=1&speed=1')
  await withProbe(page)
  await inject(page, { seenHowTo: seen })
  await beginTraining(page)
  await startBlock(page)
  await page.getByTestId('palace-show').getByRole('button', { name: 'Следующее место' }).click()
  await expect(page.getByTestId('palace-show')).toContainText('Место 2 из 6')
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
  await expect(page.getByTestId('train-start')).toContainText('Продолжить · блок')
  expect((await session(page))!.palace).toMatchObject({ phase: 'show', i: 1 })
  await goOn(page)
  await expect(page.getByTestId('palace-show')).toContainText('Место 2 из 6')
})
