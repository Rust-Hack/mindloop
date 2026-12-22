import { expect, test, type Page } from '@playwright/test'
import { checkScreen, open, watchErrors } from './helpers.ts'
import { GLYPH_ROW, ROUNDS, answerSet, beginTraining, startBlock } from './trainhelpers.ts'

const MON = '2026-12-21'
const saved = (page: Page) => page.evaluate(() => window.mindloop!.save())
const inject = (page: Page, p: Record<string, unknown>) => page.evaluate((x) => window.mindloop!.inject(x), p)
const MISS = { id: 'm', date: MON, from: 'day', level: 8, late: false, picked: '42', count: { terms: [37, 8, 5], ops: ['+', '−'], answer: 40, options: [40, 42, 39, 41] } }
const DAY = { [MON]: { date: MON, memorized: false, yesterday: null, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 7, total: 8 }, count: { correct: 4, total: 6 } } } }

/** Три похожих примера; `wrong` — в каком ошибиться. */
async function three(page: Page, wrong = -1) {
  for (let k = 0; k < 3; k++) {
    const q = page.locator('[data-testid=review-q][data-answer]')
    const ans = (await q.getAttribute('data-answer')) as string
    if (k === wrong) {
      await page.locator(`[data-option]:not([data-option="${ans}"])`).first().click()
      await expect(page.getByTestId('review-why')).toBeVisible()
    } else {
      await page.locator(`[data-option="${ans}"]`).click()
      await expect(page.getByTestId('review-why')).toHaveCount(0)
    }
    await page.getByRole('button', { name: k === 2 ? 'Итог' : 'Дальше' }).click()
  }
}

test('ошибся в счёте в вызове — на итоге один приём и похожие примеры; зачёт и уровень не меняются', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, MON)
  // последний шаг вызова: два неверных ответа, остальные верные
  await inject(page, { seenHowTo: { count: true }, progress: { v: 2, date: MON, hadYesterday: false, n: 3, done: 0, correct: 0, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 7, total: 8 } }, yesterday: null } })
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await answerSet(page, 'count', 6, [0, 3])
  await expect(page.getByTestId('day-parts')).toHaveAttribute('aria-label', 'Места 5/6 · внимание 7/8 · счёт 4/6')
  await expect(page.getByTestId('day-tip')).toContainText(/проще решить как|сначала/i)
  const before = await saved(page)
  expect(before.misses).toHaveLength(2)
  expect(before.misses[0]).toMatchObject({ date: MON, from: 'day', late: false })
  await page.getByTestId('review-start').click()
  await expect(page.getByTestId('review-expr')).toContainText('=')
  await expect(page.getByTestId('review')).toContainText('Ты выбрал:')
  await expect(page.getByTestId('review-why')).toBeVisible()
  await page.getByRole('button', { name: 'Попробовать похожий' }).click()
  await three(page, 1)
  await expect(page.getByTestId('review-done')).toContainText('Верно 2 из 3')
  await expect(page.getByTestId('review-back')).toHaveText('К итогу')
  await page.getByTestId('review-back').click()
  await expect(page.getByTestId('day-parts')).toBeVisible()
  const after = await saved(page)
  expect(after.days).toEqual(before.days)
  expect(after.training).toEqual(before.training)
  expect(after.misses.filter((m) => m.done)).toHaveLength(1)
  expect(errors).toEqual([])
})

test('время вышло: так и написано, похожие примеры без таймера', async ({ page }) => {
  await open(page, MON)
  await inject(page, { days: DAY, misses: [{ ...MISS, late: true, picked: null }] })
  await expect(page.getByTestId('day-tip')).toHaveText('На счёте вышло время. 37 + 8 − 5 проще решить как 37 + 3.')
  await page.getByRole('button', { name: 'Мой путь' }).click()
  await expect(page.getByTestId('path-week')).toContainText('Вызов сыгран 1 день из 7. В сохранённых примерах на счёте время вышло 1 раз.')
  await page.getByRole('button', { name: 'Потренировать счёт без таймера' }).click()
  await expect(page.getByTestId('review')).toContainText('Здесь не хватило времени')
  await expect(page.getByTestId('review-why')).toContainText('+8 и −5 вместе — это +3.')
  await page.getByRole('button', { name: 'Попробовать похожий' }).click()
  await expect(page.locator('.timer')).toHaveCount(0)
  await three(page)
  await expect(page.getByTestId('review-back')).toHaveText('К моему пути')
  await page.getByTestId('review-back').click()
  await expect(page.getByTestId('path-week')).toBeVisible()
})

test('разбор из «Моего пути» возвращает на то же место экрана', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 300 })
  await open(page, MON)
  await inject(page, { days: DAY, misses: [{ ...MISS, late: true, picked: null }] })
  await page.getByRole('button', { name: 'Мой путь' }).click()
  const go = page.getByRole('button', { name: 'Потренировать счёт без таймера' })
  await go.evaluate((b) => b.scrollIntoView({ block: 'start' }))
  const y = await page.evaluate(() => scrollY)
  expect(y).toBeGreaterThan(50)
  await go.click()
  await page.getByRole('button', { name: 'Попробовать похожий' }).click()
  await three(page)
  await page.getByTestId('review-back').click()
  await expect(go).toBeVisible()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y)
})

test('короткая тренировка: два задания, свой итог и свой счёт; полной не считается', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, MON, '&plan=next,find&short=1')
  await beginTraining(page, 'short')
  await expect(page.getByTestId('block-count')).toHaveText('Блок 1 из 2')
  await startBlock(page)
  await answerSet(page, 'next', ROUNDS.next as number, [2])
  await expect(page.getByTestId('block-count')).toHaveText('Блок 2 из 2')
  await startBlock(page)
  await answerSet(page, 'find', ROUNDS.find as number)
  await expect(page.getByTestId('train-summary')).toContainText('Короткая тренировка · 19 из 20')
  const t = (await saved(page)).training
  expect(t).toMatchObject({ short: [MON], done: [] })
  // ошибка в ряду — можно разобрать сразу
  await page.getByTestId('review-start').click()
  await expect(page.getByTestId('review-why')).toContainText('получается')
  await page.getByRole('button', { name: 'Попробовать похожий' }).click()
  await three(page)
  await expect(page.getByTestId('review-done')).toContainText('Верно 3 из 3')
  await expect(page.getByTestId('review-back')).toHaveText('К тренировке')
  await page.getByTestId('review-back').click()
  await expect(page.getByTestId('train-choose')).toBeVisible()
  await page.getByRole('button', { name: 'Дни и подробности' }).click()
  await expect(page.getByTestId('train-week')).toContainText('полных: 0, коротких: 1')
  expect(errors).toEqual([])
})

test('«Счёт» в тренировке: по последней цифре подходят два ответа; ошибка в десятках разбирается; начатое раньше занятие — со старыми вариантами', async ({ page }) => {
  const errors = watchErrors(page)
  await page.setViewportSize({ width: 360, height: 640 })
  await open(page, MON, '&plan=count,find&short=1')
  const t = (await saved(page)).training
  const seenHowTo = { find: true, count: true }
  await inject(page, { training: { ...t, levels: { count: 15, find: 6 } }, seenHowTo })
  await beginTraining(page, 'short')
  await startBlock(page)
  const twins = () => page.evaluate(() => {
    const o = [...document.querySelectorAll('.opts2 button')].map((b) => Number(b.textContent))
    const a = (document.querySelector('[data-testid=expr]') as HTMLElement).innerText.replace(' = ?', '').replaceAll('−', '-').split(' ')
    let x = Number(a[0])
    for (let i = 1; i < a.length; i += 2) x += (a[i] === '-' ? -1 : 1) * Number(a[i + 1])
    return { x, same: o.filter((v) => v % 10 === x % 10), n: new Set(o).size }
  })
  const q = await twins()
  expect(q.n).toBe(4)
  expect(q.same).toHaveLength(2)
  const wrong = q.same.find((v) => v !== q.x) as number
  await page.locator('.opts2 button', { hasText: new RegExp(`^${wrong}$`) }).click()
  await expect.poll(async () => (await saved(page)).misses.length).toBeGreaterThan(0)
  const s = (await saved(page)).training.session!
  expect(s.gen).toBe(2)
  const miss = (await saved(page)).misses.at(-1)!
  expect(miss).toMatchObject({ from: 'train', level: 15, picked: String(wrong) })

  // то же занятие, начатое до обновления: метки нет — варианты старые
  const old: Record<string, unknown> = { ...s, done: 0, correct: 0 }
  delete old.gen
  await open(page, MON, '&plan=count,find&short=1')
  await inject(page, { training: { ...t, levels: { count: 15, find: 6 }, session: { ...old, done: 1, correct: 1 } }, seenHowTo })
  await page.getByTestId('train-start').click()
  await expect(page.getByTestId('expr')).toBeVisible()
  expect((await twins()).same).toHaveLength(1)

  // разбор на маленьком экране
  await open(page, MON)
  await inject(page, { days: DAY, misses: [{ ...miss, from: 'train', picked: '38', count: { terms: [42, 21, 68, 61], ops: ['−', '+', '−'], answer: 28, options: [38, 29, 28, 39] } }] })
  await page.getByTestId('train-start').click()
  await page.getByTestId('review-start').click()
  await expect(page.getByTestId('review-why')).toContainText('Последняя цифра совпала. Проверим десятки.')
  await expect(page.getByTestId('review-why')).toContainText('42 − 21 + 7 = 28')
  await checkScreen(page)
  await page.screenshot({ path: test.info().outputPath('tens.png') })
  await page.getByRole('button', { name: 'Попробовать похожий' }).click()
  const ans = Number(await page.getByTestId('review-q').getAttribute('data-answer'))
  const opts = (await page.locator('[data-option]').allTextContents()).map(Number)
  const twin = opts.find((v) => v !== ans && v % 10 === ans % 10) as number
  await page.locator(`[data-option="${twin}"]`).click()
  await expect(page.getByTestId('review-tens')).toBeVisible()
  await checkScreen(page)
  await page.screenshot({ path: test.info().outputPath('twin.png') })
  expect(errors).toEqual([])
})

test('короткая начинается с того, где недавно ошибался; одно задание можно заменить один раз', async ({ page }) => {
  await open(page, MON)
  await inject(page, { days: DAY })
  await page.getByTestId('train-start').click()
  await expect(page.getByTestId('format-short')).toContainText('Повторим счёт?')
  await page.getByTestId('format-short').click()
  const rows = page.getByTestId('plan').locator('li')
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('Счёт на лету') // 4 из 6 — самое слабое
  await page.getByRole('button', { name: 'Заменить «Счёт на лету»' }).click()
  await expect(rows.first()).not.toContainText('Счёт на лету')
  const group = (x: string) => (/Найди|Повтори|Дворец/.test(x) ? 'память' : /мигнуло|Смена/.test(x) ? 'внимание' : 'мышление')
  expect(group(await rows.nth(0).innerText())).not.toBe(group(await rows.nth(1).innerText()))
  await expect(page.getByRole('button', { name: /^Заменить/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Выйти' }).click()
  expect((await saved(page)).training.session).toBeNull() // ни одного ответа — ничего не начато
})

test('проба перед «Найди на месте»: прячешь сам, после ошибки видно верную клетку, в зачёт не идёт', async ({ page }) => {
  await open(page, MON)
  await page.getByRole('button', { name: 'Играть' }).click()
  await page.getByRole('button', { name: 'Сначала попробовать' }).click()
  const grid = page.getByTestId('find-try').locator('.find-grid')
  await expect(grid.locator('svg')).toHaveCount(2)
  await page.getByRole('button', { name: 'Запомнил, прячь' }).click()
  await expect(grid.locator('svg')).toHaveCount(0)
  const ans = Number(await grid.getAttribute('data-answer'))
  await grid.locator('button').nth((ans + 1) % 9).click()
  await expect(grid.locator('.good svg')).toHaveCount(1)
  await expect(page.getByTestId('find-try')).toContainText('Он стоял здесь')
  await page.getByRole('button', { name: 'Начать вызов' }).click()
  await expect(page.locator('[data-testid=find-grid][data-answer]')).toBeVisible()
  expect((await saved(page)).progress).toMatchObject({ n: 0, done: 0 })
})

for (const scheme of ['light', 'dark'] as const) for (const [w, h] of [[360, 640], [390, 844]] as const) {
  test(`новые экраны на ${w}×${h}, ${scheme === 'light' ? 'светлая' : 'тёмная'}: кнопки от 44 px, текст от 16 px, без прокрутки вбок`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await page.setViewportSize({ width: w, height: h })
    await open(page, MON)
    await inject(page, { days: DAY, misses: [MISS] })
    const fits = async (what: string, whole = true) => {
      expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main button')].filter((b) => { const r = b.getBoundingClientRect(); return b.offsetParent && (r.height < 44 || r.width < 44) }).map((b) => b.textContent || b.getAttribute('aria-label'))), what).toEqual([])
      expect(await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()) && parseFloat(getComputedStyle(e).fontSize) < 16).length), what).toBe(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), what).toBeLessThanOrEqual(0)
      if (whole) expect(await page.evaluate(() => Math.max(...[...document.querySelectorAll('main button')].map((b) => b.getBoundingClientRect().bottom)) - window.innerHeight), what).toBeLessThanOrEqual(0)
    }
    // подсказка и разбор видны на итоге сразу, без прокрутки
    await expect(page.getByTestId('review-start')).toBeInViewport({ ratio: 1 })
    await fits('итог дня', false)
    await page.getByTestId('train-start').click()
    await page.getByRole('button', { name: 'Дни и подробности' }).click()
    await fits('дни и подробности', false)
    await page.getByRole('button', { name: 'Назад' }).click()
    await page.getByTestId('review-start').click()
    await fits('разбор: приём')
    await page.getByRole('button', { name: 'Попробовать похожий' }).click()
    const ans = await page.getByTestId('review-q').getAttribute('data-answer')
    await page.locator(`[data-option]:not([data-option="${ans}"])`).first().click()
    await fits('разбор: ошибка в похожем')
    await page.getByRole('button', { name: 'Выйти' }).click()
    await page.getByTestId('train-start').click()
    await fits('выбор занятия')
    await page.getByTestId('format-short').click()
    await fits('план короткой')
    await page.getByRole('button', { name: 'Выйти' }).click()
    await page.getByRole('button', { name: 'Мой путь' }).click()
    await fits('Мой путь', false)
    await page.getByRole('button', { name: 'Назад' }).click()
    // самый высокий разбор: ряд фигур с формой и цветом
    await inject(page, { misses: [{ id: 'g', date: MON, from: 'train', level: 16, late: false, picked: 'star-blue', next: GLYPH_ROW }] })
    await page.getByTestId('train-start').click()
    await page.getByTestId('review-start').click()
    await fits('разбор ряда')
    await page.getByRole('button', { name: 'Попробовать похожий' }).click()
    const g = await page.getByTestId('review-q').getAttribute('data-answer')
    await page.locator(`[data-option]:not([data-option="${g}"])`).first().click()
    await fits('ошибка в похожем ряду', false) // на 360×640 разбор ряда фигур можно прокрутить
  })
}

test('крупный системный шрифт (на треть больше): ничего не вылезает вбок, до главных кнопок можно дойти', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await open(page, MON)
  await inject(page, { days: DAY, misses: [MISS] })
  // так Android увеличивает текст внутри Telegram: растёт шрифт, а отступы и ширина экрана — нет
  const bigText = async (what: string, button: string) => {
    const wide = await page.evaluate(() => {
      const all = [...document.querySelectorAll<HTMLElement>('main, main *')]
      const sizes = all.map((e) => parseFloat(getComputedStyle(e).fontSize))
      all.forEach((e, i) => { e.style.fontSize = `${(sizes[i] as number) * 1.3}px` })
      const out = all.filter((e) => e.offsetParent && e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => (e.textContent ?? '').slice(0, 40))
      return { page: document.documentElement.scrollWidth - window.innerWidth, out }
    })
    expect(wide, what).toEqual({ page: 0, out: [] })
    const b = page.getByRole('button', { name: button }).first()
    await b.scrollIntoViewIfNeeded()
    await expect(b, what).toBeInViewport({ ratio: 1 })
    await b.click()
  }
  await bigText('итог дня', 'Попробовать похожий пример')
  await bigText('разбор', 'Попробовать похожий')
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('train-start').click()
  await bigText('выбор занятия', 'Короткая')
  await bigText('план короткой', 'Начать блок')
  await bigText('как играть', 'Понятно')
  await open(page, MON)
  await page.getByTestId('piggy-open').click()
  await page.getByTestId('set-words').click()
  await bigText('Копилка', 'Начать')
})
