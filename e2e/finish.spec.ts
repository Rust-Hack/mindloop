// Конец вызова после полуночи и защита от двойного нажатия. План Mindloop 1.3, разделы 3 и 4.
import { expect, test, type Page } from '@playwright/test'
import { checkScreen, open } from './helpers.ts'
import { answerSet, withProbe } from './trainhelpers.ts'

const saved = (page: Page) => page.evaluate(() => window.mindloop!.save())
const inject = (page: Page, p: Record<string, unknown>) => page.evaluate((x) => window.mindloop!.inject(x as never), p)
const seenHowTo = { find: true, blink: true, count: true, capsule: true }
const all = (n: number) => ({ correct: n, total: n })
/** Остался последний пример «Счёта». */
const last = (date: string, over: Record<string, unknown> = {}) => ({ v: 2, date, hadYesterday: false, n: 3, done: 5, correct: 5, tasks: { find: all(6), blink: all(8) }, yesterday: null, ...over })
const atCapsule = (date: string, over: Record<string, unknown> = {}) => ({ v: 2, date, hadYesterday: false, n: 1, done: 0, correct: 0, tasks: { find: all(6) }, yesterday: null, ...over })
const resume = (page: Page) => page.getByRole('button', { name: 'Продолжить' }).click()
async function lastAnswer(page: Page) {
  const tk = ((await page.getByTestId('expr').textContent()) ?? '').replace(' = ?', '').split(' ')
  let res = Number(tk[0])
  for (let i = 1; i < tk.length; i += 2) res = tk[i] === '+' ? res + Number(tk[i + 1]) : res - Number(tk[i + 1])
  await page.locator('.opts2 button', { hasText: new RegExp(`^${res}$`) }).click()
}
/** Два нажатия подряд, пока экран ещё не обновился. */
const twice = (page: Page, name: string) => page.evaluate((x) => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent?.replace(/\u00a0/g, ' ') === x) as HTMLButtonElement; b.click(); b.click() }, name)

for (const [from, to, a, b] of [['2026-12-21', '2026-12-22', '21 декабря', '22 декабря'], ['2026-12-31', '2027-01-01', '31 декабря', '1 января'], ['2026-11-30', '2026-12-01', '30 ноября', '1 декабря']] as const) {
  test(`доиграл после полуночи: ${a} → ${b}`, async ({ page }) => {
    await open(page, from, '&clock=23:59')
    await inject(page, { seenHowTo, progress: last(from) })
    await resume(page)
    await expect(page.getByTestId('expr')).toBeVisible()
    await page.evaluate((d) => { window.mindloop!.setClock('00:01'); window.mindloop!.setDate(d) }, to)
    await lastAnswer(page)
    const end = page.getByTestId('late-day')
    await expect(end).toContainText(`Вызов за ${a} завершён`)
    await expect(end).toContainText('20 из 20')
    await expect(page.getByTestId('day-parts')).toHaveAttribute('aria-label', 'Места 6/6 · внимание 8/8 · счёт 6/6')
    await expect(end).toContainText(`Уже ${b}. Сегодняшний вызов ждёт тебя.`)
    await checkScreen(page)
    const s = await saved(page)
    expect(Object.keys(s.days)).toEqual([from])
    expect(s.progress).toBeNull()
    await page.getByRole('button', { name: 'Перейти к сегодняшнему дню' }).click()
    await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible()
    await expect(end).toHaveCount(0)
    expect(await saved(page)).toEqual(s) // показ ничего не записал
  })
}

test('доиграл до полуночи — обычный итог', async ({ page }) => {
  await open(page, '2026-12-21', '&clock=23:59')
  await inject(page, { seenHowTo, progress: last('2026-12-21') })
  await resume(page)
  await lastAnswer(page)
  await expect(page.getByTestId('summary')).toContainText('20 из 20')
  await expect(page.getByTestId('late-day')).toHaveCount(0)
})

test('после полуночи: итог один раз, после перезапуска его нет; сегодняшний уже сыгран — так и пишем', async ({ page }) => {
  await open(page, '2026-12-21', '&persist=1')
  await inject(page, { seenHowTo, progress: last('2026-12-21') })
  await resume(page)
  await expect(page.getByTestId('expr')).toBeVisible()
  await page.evaluate(() => {
    const m = window.mindloop!
    m.inject({ days: { '2026-12-22': { date: '2026-12-22', memorized: false, yesterday: null, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 5, total: 8 }, count: { correct: 5, total: 6 } } } } } as never)
    m.setDate('2026-12-22')
  })
  await lastAnswer(page)
  await expect(page.getByTestId('late-day')).toContainText('Уже 22 декабря. Сегодняшний вызов уже пройден.')
  await page.goto('./?test=1&persist=1&date=2026-12-22')
  await expect(page.getByTestId('day-total')).toHaveText('15 из 20')
  await expect(page.getByTestId('late-day')).toHaveCount(0)
  expect(Object.keys((await saved(page)).days).sort()).toEqual(['2026-12-21', '2026-12-22'])
  await page.evaluate(() => localStorage.clear())
})

test('после полуночи с полной памятью телефона: счёт показываем, но сохранение не обещаем', async ({ page }) => {
  await open(page, '2026-12-21', '&persist=1')
  await inject(page, { seenHowTo, progress: last('2026-12-21') })
  await resume(page)
  await expect(page.getByTestId('expr')).toBeVisible()
  await page.evaluate(() => { window.mindloop!.setDate('2026-12-22'); Storage.prototype.setItem = () => { throw new Error('полно') } })
  await lastAnswer(page)
  await expect(page.getByTestId('late-day')).toContainText('20 из 20')
  await expect(page.getByTestId('late-day')).toContainText('Телефон не сохранил результат')
  await page.evaluate(() => localStorage.clear())
})

test('друзья включены: результат после полуночи уходит один раз под своей датой, показ ничего не отправляет', async ({ page }) => {
  await open(page, '2026-12-21', '&net=mock&tgname=Аня')
  await page.getByTestId('friends-open').click()
  await page.getByRole('button', { name: 'Включить' }).click()
  await expect.poll(async () => (await saved(page)).friends.invite).toMatch(/^[0-9a-f]{10}$/)
  await page.getByRole('button', { name: 'Назад' }).click()
  await inject(page, { seenHowTo, progress: last('2026-12-21') })
  await resume(page)
  await expect(page.getByTestId('expr')).toBeVisible()
  await page.evaluate(() => window.mindloop!.setDate('2026-12-22'))
  await lastAnswer(page)
  await expect(page.getByTestId('late-day')).toBeVisible()
  await expect.poll(async () => (await saved(page)).friends.sent).toContain('2026-12-21')
  const calls = () => page.evaluate(() => window.mindloop!.net!.log.length)
  const n = await calls()
  await page.waitForTimeout(500)
  expect(await calls()).toBe(n)
  const sent = await page.evaluate(() => JSON.parse(localStorage.getItem('mindloop.mock') ?? '{}').results as Record<string, { day: string }[]>)
  expect(Object.values(sent).flat().map((x) => x.day)).toEqual(['2026-12-21'])
})

test('два нажатия «Сегодня без капсулы» до обновления экрана: один пропуск, дальше — вспышки без ответов', async ({ page }) => {
  await open(page, '2026-12-21')
  await inject(page, { seenHowTo })
  await page.getByTestId('settings-open').click()
  await page.getByTestId('pilot-open').click()
  await page.getByRole('button', { name: 'Начать 14 дней' }).click()
  await page.waitForTimeout(500) // сразу после согласия экран полсекунды не принимает касаний
  await page.getByRole('button', { name: 'Назад' }).click()
  await page.getByRole('button', { name: 'Назад' }).click()
  await inject(page, { progress: atCapsule('2026-12-21', { pt: 1 }) })
  await resume(page)
  await expect(page.getByTestId('capsule-show')).toBeVisible()
  await twice(page, 'Сегодня без капсулы')
  await expect(page.getByTestId('blink')).toBeVisible()
  const s = await saved(page)
  expect(s.progress).toMatchObject({ n: 2, done: 0, tasks: { find: all(6) } })
  expect((s.progress as unknown as { tasks: object }).tasks).toEqual({ find: all(6) })
  expect(s.pilot!.caps).toMatchObject({ made: 0, none: 1 })
})

test('двойные нажатия на «Запомнил», прогнозе и «Оставить прошлую» не перескакивают через задание', async ({ page }) => {
  await open(page, '2026-12-21')
  await inject(page, { seenHowTo, progress: atCapsule('2026-12-21') })
  await resume(page)
  for (const _ of [1, 2]) { await page.getByRole('button', { name: 'Дальше', exact: true }).click(); await page.waitForTimeout(80) }
  await twice(page, 'Запомнил')
  await expect(page.getByTestId('capsule-forecast')).toBeVisible()
  await twice(page, '2')
  await expect(page.getByTestId('blink')).toBeVisible()
  let s = await saved(page)
  expect(s.progress).toMatchObject({ n: 2, done: 0 })
  expect(s.capsule).toMatchObject({ forecast: 2, day: '2026-12-21' })
  // назавтра капсулу не открывал: «Оставить прошлую» дважды
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
  await page.evaluate(() => window.mindloop!.setDate('2026-12-22'))
  await inject(page, { old: null, progress: atCapsule('2026-12-22') })
  await page.getByRole('button', { name: 'Продолжить вызов' }).click()
  await expect(page.getByTestId('capsule-ask')).toBeVisible()
  await twice(page, 'Оставить прошлую')
  await expect(page.getByTestId('blink')).toBeVisible()
  s = await saved(page)
  expect(s.progress).toMatchObject({ n: 2, done: 0 })
  expect((s.progress as unknown as { tasks: object }).tasks).toEqual({ find: all(6) })
})

test('два нажатия «Попробовать в тренировке»: уровень принят один раз', async ({ page }) => {
  await open(page, '2026-12-21')
  await withProbe(page)
  await inject(page, { seenHowTo })
  await page.getByTestId('settings-open').click()
  await page.getByTestId('pilot-open').click()
  await page.getByRole('button', { name: 'Начать 14 дней' }).click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Назад' }).click()
  await page.getByRole('button', { name: 'Назад' }).click()
  await page.getByTestId('train-start').click()
  await page.getByTestId('fit-open').click()
  await page.getByTestId('fit-pick').locator('[data-task="count"]').click()
  await page.getByRole('button', { name: 'Начать подбор' }).click()
  await answerSet(page, 'count', 8)
  await expect(page.getByTestId('fit-result')).toBeVisible()
  await twice(page, 'Попробовать в тренировке')
  await expect(page.getByTestId('fit-trial')).toBeVisible()
  expect((await saved(page)).pilot!.fit).toMatchObject({ taken: 1, dropped: 0 })
})
