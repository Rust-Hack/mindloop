import { expect, test, type Page } from '@playwright/test'
import { answerBlink, open, watchErrors } from './helpers.ts'
import { answerSet, beginTraining, session, startBlock, withProbe } from './trainhelpers.ts'

const SUN = '2026-12-13' // воскресенье: на пример 5 секунд, это самый короткий срок
const progress = async (page: Page) => (await page.evaluate(() => window.mindloop!.save())).progress

/** Свернули игру и вернулись. */
const background = (page: Page, ms: number) => page.evaluate((t) => new Promise<void>((res) => {
  let hidden = true
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') })
  document.dispatchEvent(new Event('visibilitychange'))
  setTimeout(() => { hidden = false; document.dispatchEvent(new Event('visibilitychange')); res() }, t)
}), ms)

/** Сразу открыть вызов на нужном шаге. */
async function atStep(page: Page, date: string, n: number) {
  await open(page, date)
  await page.evaluate(([d, k]) => window.mindloop!.inject({
    seenHowTo: { find: true, blink: true, count: true, yesterday: true },
    progress: { date: d as string, hadYesterday: false, n: k as number, done: 0, correct: 0, tasks: { find: { correct: 6, total: 6 } }, yesterday: null },
  }), [date, n] as const)
  await page.getByRole('button', { name: 'Продолжить' }).click()
}

test('старый недоигранный вызов не мешает сегодняшнему; доигрывается вне зачёта', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = watchErrors(page)
  await open(page, SUN)
  await page.getByRole('button', { name: 'Играть' }).click()
  await page.getByTestId('howto').getByRole('button', { name: 'Понятно' }).click()
  const grid = page.locator('[data-testid=find-grid][data-answer]')
  await grid.locator('button').nth(Number(await grid.getAttribute('data-answer'))).click()
  await expect.poll(async () => (await progress(page))?.done).toBe(1)
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
  await page.evaluate(() => window.mindloop!.setDate('2026-12-16'))
  await expect(page.getByTestId('old-attempt')).toContainText('Вызов за 13 декабря остался недоигранным')
  await page.getByRole('button', { name: 'Играть сегодня' }).click()
  await expect(grid).toBeVisible()
  expect((await progress(page))?.date).toBe('2026-12-16')
  expect((await page.evaluate(() => window.mindloop!.save())).old).toMatchObject({ date: SUN, done: 1 })
  // старую попытку доигрываем отдельно: серии и записи дня нет
  await open(page, '2026-12-16')
  await page.evaluate((d) => window.mindloop!.inject({
    seenHowTo: { find: true, blink: true, count: true, yesterday: true },
    old: { date: d, hadYesterday: false, n: 3, done: 5, correct: 4, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 7, total: 8 } }, yesterday: null },
  }), SUN)
  await page.getByRole('button', { name: 'Доиграть вне зачёта' }).click()
  await expect(page.locator('.bar-label')).toContainText('вне зачёта')
  await page.locator('.opts2 button').first().click()
  await expect(page.getByTestId('old-result')).toContainText('из 20')
  await page.getByRole('button', { name: 'На главный экран' }).click()
  const s = await page.evaluate(() => window.mindloop!.save())
  expect(s.days).toEqual({})
  expect(s.old).toBeNull()
  await expect(page.getByTestId('first-note')).toBeVisible() // зачтённых дней нет: серия не началась
  await expect(page.getByTestId('streak')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible()
  expect(errors).toEqual([])
})

test('старую попытку можно убрать; открытый, но не начатый вызов старым не считается', async ({ page }) => {
  await open(page, '2026-12-16')
  await page.evaluate((d) => window.mindloop!.inject({ progress: { date: d, hadYesterday: false, n: 0, done: 2, correct: 1, tasks: {}, yesterday: null } }), SUN)
  await page.getByRole('button', { name: 'Убрать' }).click()
  await expect(page.getByTestId('old-attempt')).toHaveCount(0)
  expect(await progress(page)).toBeNull()
  await page.evaluate((d) => window.mindloop!.inject({ progress: { date: d, hadYesterday: false, n: 0, done: 0, correct: 0, tasks: {}, yesterday: null } }), SUN)
  await expect(page.getByTestId('old-attempt')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible()
})

test('счёт: окно «Выйти?» останавливает время и прячет пример; повторная пауза не даёт второго таймера', async ({ page }) => {
  await atStep(page, SUN, 3)
  const expr = page.getByTestId('expr')
  await expect(expr).toBeVisible()
  const first = await expr.textContent()
  await page.waitForTimeout(1500)
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Выйти' }).click()
    await expect(expr).toBeHidden() // условие спрятано
    await page.waitForTimeout(3000) // вместе это больше пяти секунд на пример
    await page.getByTestId('exit-dialog').getByRole('button', { name: 'Остаться' }).click()
    await expect(expr).toHaveText(first as string)
  }
  expect((await progress(page))?.done).toBe(0)
  // остаток не обнулился и не начался заново: из пяти секунд полторы уже прошли
  const t0 = Date.now()
  await expect.poll(async () => (await progress(page))?.done, { timeout: 6000, intervals: [50] }).toBe(1)
  const waited = Date.now() - t0
  expect(waited).toBeGreaterThan(2000)
  expect(waited).toBeLessThan(4300)
  await page.waitForTimeout(400)
  expect((await progress(page))?.done).toBe(1) // ошибка одна, а не две
})

test('свернули игру: время стоит, после возврата — «Продолжить»', async ({ page }) => {
  await atStep(page, SUN, 3)
  await expect(page.getByTestId('expr')).toBeVisible()
  await background(page, 6000)
  await expect(page.getByTestId('pause-dialog')).toContainText('Время стояло')
  expect((await progress(page))?.done).toBe(0)
  await expect(page.getByTestId('expr')).toBeHidden()
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await expect(page.getByTestId('expr')).toBeVisible()
})

test('«Где мигнуло»: пауза посреди показа — попытка показывается заново, ошибки нет', async ({ page }) => {
  const errors = watchErrors(page)
  await atStep(page, SUN, 2)
  await expect(page.getByTestId('blink')).toBeVisible()
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.waitForTimeout(1500)
  await expect(page.getByTestId('blink')).toHaveAttribute('data-phase', 'intro') // без паузы место уже спросили бы
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Остаться' }).click()
  await page.locator('[data-testid=blink][data-answer]').waitFor({ timeout: 8000 })
  expect((await progress(page))?.done).toBe(0)
  // пауза, когда место уже спросили: вопрос ждёт, ответ принимается один раз
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Остаться' }).click()
  await answerBlink(page)
  await expect.poll(async () => (await progress(page))?.done).toBe(1)
  expect((await progress(page))?.correct).toBe(1)
  expect(errors).toEqual([])
})

test('«Смена правил» в тренировке: пауза останавливает время на карточку', async ({ page }) => {
  await open(page, '2026-12-07', '&plan=shift,find,next,order&short=1')
  await withProbe(page)
  await beginTraining(page)
  await startBlock(page)
  await answerSet(page, 'shift', 1)
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.waitForTimeout(7000)
  expect(await session(page)).toMatchObject({ done: 1, correct: 1 })
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Остаться' }).click()
  await answerSet(page, 'shift', 1)
  expect(await session(page)).toMatchObject({ done: 2, correct: 2 })
})

test('замер: пауза начинает прерванное задание заново', async ({ page }) => {
  await open(page, '2026-12-07', '&short=1')
  await page.getByTestId('probe-start').click()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  await page.getByTestId('howto').getByRole('button', { name: 'Понятно' }).click()
  await expect(page.getByTestId('stop')).toContainText('3 из 12', { timeout: 15_000 })
  await page.getByRole('button', { name: 'Выйти' }).click()
  await expect(page.getByTestId('exit-dialog')).toContainText('начнётся заново')
  await expect(page.getByTestId('stop')).toHaveCount(0)
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Остаться' }).click()
  await expect(page.getByTestId('stop')).toContainText('1 из 12')
})

test('тренировку открыли и закрыли без ответа: ничего не начато, замер доступен', async ({ page }) => {
  await open(page, '2026-12-07', '&plan=find,shift,next,order&short=1')
  await beginTraining(page)
  await expect(page.getByRole('button', { name: 'Завершить занятие' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Выйти' }).click()
  expect(await session(page)).toBeNull()
  await expect(page.getByTestId('train-start')).not.toContainText('Продолжить')
  await expect(page.getByTestId('probe-start')).toBeVisible()
  // и из самого задания, если ответа ещё не было
  await beginTraining(page)
  await startBlock(page)
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти', exact: true }).click()
  expect(await session(page)).toBeNull()
  // начатая тренировка замеру не мешает
  await beginTraining(page)
  await startBlock(page)
  await answerSet(page, 'find', 1)
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти', exact: true }).click()
  await expect(page.getByTestId('train-start')).toContainText('Продолжить · блок')
  await page.getByTestId('probe-start').click()
  await expect(page.getByTestId('probe-intro')).toBeVisible()
})

test('«Завершить занятие совсем» из задания: честное «Готово 0 из 4», тренировка не засчитана', async ({ page }) => {
  await open(page, '2026-12-07', '&plan=find,shift,next,order&short=1')
  await beginTraining(page)
  await startBlock(page)
  await answerSet(page, 'find', 2)
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByRole('button', { name: 'Завершить занятие совсем' }).click()
  await page.getByTestId('end-yes').click()
  await expect(page.getByTestId('train-verdict')).toContainText('Готово 0 из 4')
  await page.getByRole('button', { name: 'Готово' }).click()
  const t = (await page.evaluate(() => window.mindloop!.save())).training
  expect(t.session).toBeNull()
  expect(t.done).toEqual([])
})

test('обрыв сети посреди вызова: «Где мигнуло» уже в игре и ничего не догружает', async ({ page, context }) => {
  await open(page, SUN)
  await context.setOffline(true)
  await page.evaluate((p) => window.mindloop!.inject(p as never), { seenHowTo: { blink: true }, progress: { v: 2, date: SUN, hadYesterday: false, n: 2, done: 0, correct: 0, tasks: {}, yesterday: null } })
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await answerBlink(page)
  expect(await progress(page)).toMatchObject({ n: 2, done: 1, correct: 1 })
})

test('обрыв сети на «Копилке»: не пустой экран, можно повторить и уйти назад', async ({ page }) => {
  await page.route(/assets\/Piggy-.*\.js/, (r) => r.abort())
  await open(page, SUN)
  await page.getByTestId('piggy-open').click()
  await expect(page.getByTestId('load-failed')).toBeVisible()
  await page.getByRole('button', { name: 'Назад' }).click()
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
  await page.unroute(/assets\/Piggy-.*\.js/)
  await page.getByTestId('piggy-open').click()
  await expect(page.getByTestId('load-failed')).toHaveCount(0)
})

test('набор «Копилки» не скачался: «Начать» ещё раз срабатывает без перезапуска; второй отказ подряд — понятный выход', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (r) => { if (/assets\/words-en-.*\.js/.test(r.url())) asked.push(r.url()) })
  await open(page, SUN)
  await page.getByTestId('piggy-open').click()
  await page.getByTestId('set-words').click()
  await page.route(/assets\/words-en-.*\.js/, (r) => r.abort())
  await page.getByTestId('piggy-start').click()
  await expect(page.getByRole('alert')).toContainText('нажми кнопку ещё раз')
  await page.unroute(/assets\/words-en-.*\.js/)
  await page.getByTestId('piggy-start').dblclick()
  await expect(page.getByTestId('piggy-card')).toBeVisible()
  expect(asked).toHaveLength(2) // сорвавшийся и один новый, хотя нажали дважды

  await open(page, SUN)
  await page.getByTestId('piggy-open').click()
  await page.getByTestId('set-words').click()
  await page.route(/assets\/words-en-.*\.js/, (r) => r.abort())
  await page.getByTestId('piggy-start').click()
  await expect(page.getByRole('alert')).toContainText('ещё раз')
  await page.getByTestId('piggy-start').click()
  await expect(page.getByTestId('piggy-failed')).toContainText('Не удалось загрузить набор. Проверь связь и открой игру заново.')
  await expect(page.getByRole('button', { name: 'Открыть игру заново' })).toBeVisible()
  await page.getByRole('button', { name: 'К игре' }).click()
  await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible()
  const s = await page.evaluate(() => window.mindloop!.save())
  expect([s.cards.length, s.piggy.newDone]).toEqual([0, 0]) // карточки и дневной лимит не тронуты
})

test('«Что дальше»: после ошибки — правило словами и кнопка, после верного — сразу дальше', async ({ page }) => {
  await open(page, '2026-12-07', '&plan=next,find,shift,order&short=1')
  await beginTraining(page)
  await startBlock(page)
  const el = page.getByTestId('next')
  const ans = await el.getAttribute('data-answer')
  await page.locator(`.opts2 button:not([data-option="${ans}"])`).first().click()
  await expect(page.getByTestId('next-explain')).toContainText('получается')
  await expect(page.getByTestId('next-explain')).not.toContainText('/')
  await page.getByRole('button', { name: 'Понятно, дальше' }).click()
  await expect(el).toContainText('2 из 10')
  await answerSet(page, 'next', 1)
  await expect(page.getByTestId('next-explain')).toHaveCount(0)
})

test('вернулся после перерыва: недоигранное старше недели не предлагаем, один прошлый день «серией» не называем', async ({ page }) => {
  const day = (date: string) => ({ date, memorized: false, yesterday: null, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 7, total: 8 }, count: { correct: 5, total: 6 } } })
  await open(page, '2026-12-16')
  const put = (old: string) => page.evaluate(([d, o]) => window.mindloop!.inject({ days: { '2026-11-01': d }, old: { v: 2, date: o, hadYesterday: false, n: 1, done: 2, correct: 2, tasks: {}, yesterday: null } }), [day('2026-11-01'), old] as const)
  await put('2026-12-09')
  await expect(page.getByTestId('old-attempt')).toBeVisible()
  await put('2026-12-08')
  await expect(page.getByTestId('old-attempt')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Играть', exact: true })).toBeVisible()
  await expect(page.getByTestId('streak')).toHaveText('Серия: начнём сегодня')
})

test('следующий шаг внутри экрана открывается сверху, а не с середины', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 420 })
  await open(page, '2026-12-16')
  const down = async () => { await page.evaluate(() => window.scrollTo(0, 9999)); expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0) }
  const click = (id: string) => page.getByTestId(id).evaluate((e) => (e as HTMLElement).click()) // без подкрутки к кнопке, как палец на видимой кнопке
  await page.getByTestId('train-start').click()
  await expect(page.getByTestId('train-choose')).toBeVisible()
  await down()
  await click('fit-open')
  await expect(page.getByTestId('fit-pick')).toBeVisible()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await down()
  await page.getByTestId('fit-pick').getByRole('button', { name: 'Назад' }).evaluate((e) => (e as HTMLElement).click())
  await expect(page.getByTestId('fit-pick')).toHaveCount(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('знакомство на 320×568 помещается целиком, вместе со словами про напоминание', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('./?test=1&date=2026-12-16&welcome=1&net=mock')
  await expect(page.getByTestId('welcome')).toContainText('Бот напомнит')
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0)
})

test('озвучка экрана: у разделов есть заголовок, итог ответа читается словом', async ({ page }) => {
  await open(page, '2026-12-24')
  await page.getByTestId('piggy-open').click()
  await expect(page.getByRole('heading', { name: 'Копилка', level: 1 })).toBeVisible()
  await open(page, '2026-12-24')
  await page.evaluate(() => window.mindloop!.loadDemo(true))
  await page.evaluate(() => window.mindloop!.inject({ misses: [{ id: 'm', date: '2026-12-24', from: 'day', late: false, level: 5, picked: '54', count: { terms: [62, 18], ops: ['−'], answer: 44, options: [44, 54, 45, 43] } }] } as never))
  await page.getByTestId('review-start').click()
  await page.getByRole('button', { name: 'Попробовать похожий' }).click()
  for (const right of [true, false]) {
    const ans = await page.locator('[data-testid=review-q][data-answer]').getAttribute('data-answer')
    await page.locator(right ? `[data-option="${ans}"]` : `[data-option]:not([data-option="${ans}"])`).first().click()
    await expect(page.locator('.say')).toHaveText(right ? 'Верно' : 'Неверно')
    await page.getByRole('button', { name: /^(Дальше|Итог)$/ }).click()
  }
})
