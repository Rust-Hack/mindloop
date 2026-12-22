import { expect, test, type Page } from '@playwright/test'
import { exitAndResume as _unused, open, watchErrors } from './helpers.ts'
import { ROUNDS, answerSet, beginTraining, session, startBlock, withProbe } from './trainhelpers.ts'

void _unused

const MON = '2026-12-07' // понедельник
const TUE = '2026-12-08'

const startTraining = (page: Page) => beginTraining(page)
const exitFromPlay = async (page: Page) => {
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
  await expect(page.getByTestId('train-card')).toBeVisible()
}

test.describe('карточка «Тренировка»', () => {
  test('дни по умолчанию пн, ср, сб; «сегодня день тренировки» и «следующая — в …»; дни меняются нажатием', async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, MON)
    const when = page.getByTestId('train-when')
    await expect(when).toHaveText('Сегодня день тренировки')
    const details = async () => { await page.getByTestId('train-start').click(); await page.getByRole('button', { name: 'Дни и подробности' }).click() }
    const back = () => page.getByRole('button', { name: 'Назад' }).click()
    await details()
    const days = page.getByTestId('days').getByRole('button')
    await expect(days).toHaveCount(7)
    const pressed = await days.evaluateAll((els) => els.map((e) => e.getAttribute('aria-pressed') === 'true' ? e.textContent : null).filter(Boolean))
    expect(pressed).toEqual(['пн', 'ср', 'сб'])
    for (const b of await days.all()) expect((await b.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    await back()
    await page.evaluate(() => window.mindloop!.setDate('2026-12-08'))
    await expect(when).toHaveText('Следующая — в среду')
    await page.evaluate(() => window.mindloop!.setDate('2026-12-10'))
    await expect(when).toHaveText('Следующая — в субботу')
    await details()
    await page.getByTestId('days').getByRole('button', { name: 'сб' }).click()
    await back()
    await expect(when).toHaveText('Следующая — в понедельник')
    await details()
    await page.getByTestId('days').getByRole('button', { name: 'чт' }).click()
    await back()
    await expect(when).toHaveText('Сегодня день тренировки')
    expect((await page.evaluate(() => window.mindloop!.save())).training.days).toEqual([1, 3, 4])
    await details()
    await expect(page.getByTestId('honest')).toContainText('Для разминки хватит вызова дня')
    await expect(page.getByTestId('honest')).toContainText('2–3 раза в неделю по 20–30 минут')
    expect(errors).toEqual([])
  })

  test('главный экран 390×844: «Играть» (или итог вызова) и кнопка тренировки видны без прокрутки; сыгранный вызов — компактная строка', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '2026-12-13')
  const inView = async (sel: string) => page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().bottom <= window.innerHeight, sel)
  expect(await inView('.play-btn')).toBe(true)
  expect(await inView('[data-testid=train-start]')).toBe(true)
  expect(await inView('[data-testid=piggy-open]')).toBe(true) // и вход в Копилку — рядом с тренировкой, тоже без прокрутки
  await page.evaluate(() => window.mindloop!.loadDemo(true))
  await expect(page.getByTestId('summary')).toBeVisible()
  expect(await inView('[data-testid=summary] .btn')).toBe(true)
  await expect(page.getByTestId('day-total')).toHaveText('16 из 20')
  // обычный день — три задания, без пар прошлых версий
  await page.evaluate(() => { const { days } = window.mindloop!.save(); const d = days['2026-12-13']!; window.mindloop!.inject({ days: { ...days, '2026-12-13': { ...d, yesterday: null } } } as never) })
  expect(await inView('[data-testid=train-start]')).toBe(true)
  expect(await inView('[data-testid=piggy-open]')).toBe(true)
  const sound = page.getByRole('button', { name: /Звук/ })
  const bb = await sound.boundingBox()
  expect(bb!.width).toBeGreaterThanOrEqual(44)
  expect(bb!.height).toBeGreaterThanOrEqual(44)
})

test('дни тренировки не уже 44 px на 360', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await open(page, '2026-12-07')
  await page.getByTestId('train-start').click()
  await page.getByRole('button', { name: 'Дни и подробности' }).click()
  for (const b of await page.getByTestId('days').getByRole('button').all()) {
    const bb = await b.boundingBox()
    expect(bb!.width).toBeGreaterThanOrEqual(44)
    expect(bb!.height).toBeGreaterThanOrEqual(44)
  }
})

test('перезагрузка страницы посреди тренировки (с настоящим сохранением): продолжаешь с того же места', async ({ page }) => {
  const url = './?test=1&date=2026-12-07&persist=1&plan=find,shift,next,order&short=1'
  await page.goto(url)
  await page.evaluate(() => { window.localStorage.clear() })
  await page.reload()
  await withProbe(page)
  await beginTraining(page)
  await startBlock(page)
  await answerSet(page, 'find', 4, [1])
  await page.reload()
  await expect(page.getByTestId('train-start')).toContainText('Продолжить · блок 1 из 4')
  await page.getByTestId('train-start').click()
  await expect(page.locator('[data-testid=find-grid][data-answer]')).toBeVisible()
  expect(await session(page)).toMatchObject({ block: 0, done: 4, correct: 3 })
  await answerSet(page, 'find', 6)
  await expect(page.getByTestId('block-intro')).toBeVisible()
  await page.reload()
  await page.getByTestId('train-start').click()
  await expect(page.getByTestId('block-count')).toHaveText('Блок 2 из 4')
  await page.evaluate(() => { window.localStorage.clear() })
})

test('лесенка видна игроку: «Уровень N», строка с причиной после десятка попыток', async ({ page }) => {
  await open(page, MON, '&plan=find,shift,next,order&short=1')
  await withProbe(page)
  await startTraining(page)
  await startBlock(page)
  await expect(page.getByTestId('level-chip')).toHaveText('Уровень 4')
  await answerSet(page, 'find', 10)
  await expect(page.getByTestId('block-intro')).toContainText('10 из 10 — уровень 5 ↑')
  await startBlock(page)
  await expect(page.getByTestId('level-chip')).toHaveText('Уровень 4')
  await answerSet(page, 'shift', 20, true)
  await expect(page.getByTestId('block-intro')).toContainText('0 из 20 — уровень 3 ↓, следующий подход легче')
  await startBlock(page)
  await answerSet(page, 'next', 10, [0, 1]) // 8 из 10
  await expect(page.getByTestId('block-intro')).toContainText('8 из 10 — держим уровень 4')
})

test('в любой другой день тренироваться можно', async ({ page }) => {
    await open(page, TUE, '&plan=find,shift,next,order&short=1')
    await withProbe(page)
    await expect(page.getByTestId('train-when')).toContainText('Следующая')
    await startTraining(page)
    await expect(page.getByTestId('block-count')).toHaveText('Блок 1 из 4')
  })
})

test('тренировка: четыре блока, «блок N из 4», пауза между блоками, итог; лесенка поднимает и опускает уровень', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = watchErrors(page)
  await open(page, MON, '&plan=find,shift,next,order&short=1')
  await withProbe(page)
  await startTraining(page)
  const plan = ['find', 'shift', 'next', 'order']
  for (let b = 0; b < 4; b++) {
    await expect(page.getByTestId('block-count')).toHaveText(`Блок ${b + 1} из 4`)
    if (b > 0) await expect(page.getByTestId('prev-block')).toContainText('Пауза')
    await startBlock(page)
    await expect(page.getByTestId('training-play')).toHaveAttribute('data-task', plan[b] as string)
    await expect(page.locator('.bar-label')).toContainText(`Блок ${b + 1} из 4`)
    // блок 1 — всё верно (уровень вверх), блок 2 — всё неверно (вниз), остальные — 85% (на месте)
    const task = plan[b] as string
    const n = ROUNDS[task] as number
    if (b === 0) await answerSet(page, task, n)
    else if (b === 1) await answerSet(page, task, n, true)
    else if (b === 2) await answerSet(page, task, n, [0]) // 9 из 10: ровно 90% — уровень не меняется
    else await answerSet(page, task, n)
    if (b < 3) await expect(page.getByTestId('block-intro')).toBeVisible()
  }
  await expect(page.getByTestId('train-summary')).toBeVisible()
  await expect(page.getByTestId('train-summary').getByTestId('mascot-oops')).toBeVisible() // блок «Смена правил» целиком неверный: общая доля верных ниже порога 60%
  await expect(page.getByTestId('result-find')).toContainText('Найди на месте · 10 из 10')
  await expect(page.getByTestId('result-find')).toContainText('Все ответы верны. Дальше уровень 5.')
  await expect(page.getByTestId('result-shift')).toContainText('Уровень 4 — 0 из 20. Дальше уровень 3.')
  const saved = await page.evaluate(() => window.mindloop!.save())
  expect(saved.training.levels.find).toBe(5)
  expect(saved.training.levels.shift).toBe(3)
  expect(saved.training.levels.next).toBe(4)
  expect(saved.training.done).toEqual([MON])
  await page.getByRole('button', { name: 'Готово' }).click()
  await expect(page.getByTestId('train-when')).toContainText('Сегодня уже занимался')
  expect((await session(page))).toBeNull()
  expect(errors).toEqual([])
})

test('выход посреди тренировки: «Продолжить» ведёт на то же место, ответы не меняются', async ({ page }) => {
  test.setTimeout(90_000)
  const errors = watchErrors(page)
  await open(page, MON, '&plan=find,shift,next,order&short=1')
  await withProbe(page)
  await startTraining(page)
  await startBlock(page)
  await answerSet(page, 'find', 3, [1]) // 3 ответа, второй неверный
  expect(await session(page)).toMatchObject({ block: 0, set: 0, done: 3, correct: 2, kind: 'train' })
  await exitFromPlay(page)
  await expect(page.getByTestId('train-start')).toContainText('Продолжить · блок 1 из 4')
  await page.getByTestId('train-start').click()
  await expect(page.locator('[data-testid=find-grid][data-answer]')).toBeVisible() // сразу задание, без «Как играть» и без паузы
  expect(await session(page)).toMatchObject({ block: 0, done: 3, correct: 2 })
  await answerSet(page, 'find', 7)
  await expect(page.getByTestId('block-intro')).toBeVisible()
  expect((await session(page))).toMatchObject({ block: 1, set: 0, done: 0 })
  // выход на паузе между блоками: продолжить — со 2-го блока
  await page.getByRole('button', { name: 'Продолжить позже' }).click()
  await expect(page.getByTestId('train-start')).toContainText('Продолжить · блок 2 из 4')
  await page.getByTestId('train-start').click()
  await expect(page.getByTestId('block-count')).toHaveText('Блок 2 из 4')
  // результат первого блока сохранился: 9 из 10 → уровень на месте
  const saved = await page.evaluate(() => window.mindloop!.save())
  expect(saved.training.blocks).toHaveLength(1)
  expect(saved.training.levels.find).toBe(4)
  expect(errors).toEqual([])
})

test('«Дворец», «Счёт на лету» и «Где мигнуло» в тренировке; «Как играть» перед первым разом', async ({ page }) => {
  test.setTimeout(150_000)
  const errors = watchErrors(page)
  await open(page, MON, '&plan=palace,count,blink,find&short=1&speed=0.05')
  await withProbe(page)
  await startTraining(page)
  await page.getByRole('button', { name: 'Начать блок' }).click()
  await expect(page.getByTestId('howto')).toContainText('Дворец')
  await page.getByTestId('howto').getByRole('button', { name: 'Понятно' }).click()
  await expect(page.getByTestId('palace-show')).toBeVisible()
  // пока ждём — примеры «Счёта на лету» и таймер «Дворец вернётся через …»
  await expect(page.getByTestId('palace-back')).toContainText('Дворец вернётся через 0:')
  await expect(page.getByTestId('expr')).toBeVisible()
  await answerSet(page, 'palace', ROUNDS.palace as number)
  await expect(page.getByTestId('block-intro')).toBeVisible()
  await startBlock(page)
  await answerSet(page, 'count', 10)
  await startBlock(page)
  await answerSet(page, 'blink', 10)
  await startBlock(page)
  await answerSet(page, 'find', 10)
  await expect(page.getByTestId('train-summary')).toBeVisible()
  const saved = await page.evaluate(() => window.mindloop!.save())
  expect(saved.training.levels.palace).toBe(4) // маршрут из 6 мест: до десяти попыток для решения «лесенки» ещё копится
  expect(errors).toEqual([])
})

test('тренировка не ломает вызов дня: он играется как раньше, а сложность дня не подстраивается', async ({ page }) => {
  await open(page, TUE, '&plan=find,shift,next,order&short=1')
  await withProbe(page)
  await expect(page.getByTestId('level')).toHaveText('Сегодня: вторник, легко')
  await startTraining(page)
  await startBlock(page)
  await answerSet(page, 'find', 10)
  await page.getByRole('button', { name: 'Завершить занятие' }).click()
  await expect(page.getByTestId('train-verdict')).toHaveText('Готово 1 из 4')
  await page.getByRole('button', { name: 'Готово' }).click()
  await expect(page.getByTestId('train-start')).not.toContainText('Продолжить')
  expect((await page.evaluate(() => window.mindloop!.save())).training.done).toEqual([]) // часть занятия — не полная тренировка
  // уровень тренировки поднялся, а уровень вызова дня остался по дню недели
  expect((await page.evaluate(() => window.mindloop!.save())).training.levels.find).toBe(5)
  await expect(page.getByTestId('level')).toHaveText('Сегодня: вторник, легко')
  await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible()
})

test('«Дворец»: выход посреди ожидания сохраняет маршрут и время; примеры ожидания в лесенку не идут', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page, MON, '&plan=palace,find,shift,next&short=1&speed=0.15')
  await withProbe(page)
  await startTraining(page)
  await startBlock(page)
  await expect(page.getByTestId('palace-back')).toBeVisible({ timeout: 15_000 })
  const before = (await session(page))!
  expect((before as unknown as { palace: { phase: string } }).palace.phase).toBe('wait')
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('train-start').click() // сразу в задание, без паузы
  await expect(page.getByTestId('training-play')).toHaveAttribute('data-task', 'palace')
  await expect(page.locator('[data-testid=palace-back], [data-testid=palace-q]').first()).toBeVisible()
  await answerSet(page, 'palace', ROUNDS.palace as number, [0])
  await expect(page.getByTestId('block-intro')).toBeVisible()
  expect((await page.evaluate(() => window.mindloop!.save())).training.blocks).toHaveLength(1)
  expect(((await page.evaluate(() => window.mindloop!.save())).training.blocks as { total: number }[])[0]!.total).toBe(6) // только места маршрута, не примеры ожидания
})
