import { expect, type Page } from '@playwright/test'

/** Для снимков: вызывается на ключевых экранах. */
export type Step = (name: string) => Promise<void>

export function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))
  return errors
}

export const open = async (page: Page, date: string, extra = '') => {
  await page.goto(`./?test=1&date=${date}${extra}`)
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
}

/** «Как играть» показывается один раз на задание: в первый день ждём его и закрываем. */
async function howto(page: Page, expected: boolean, step?: Step, name = '') {
  if (!expected) return
  await page.getByTestId('howto').waitFor()
  await step?.(`howto-${name}`)
  await page.getByTestId('howto').getByRole('button', { name: 'Понятно' }).click()
}

/** Вопросы по парам: верный ответ или заведомо неверный. */
export async function quiz(page: Page, date: string, indices: number[], right: boolean, step?: Step, name = 'quiz') {
  for (const i of indices) {
    await expect(page.getByTestId('quiz-word')).toBeVisible()
    const q = await page.evaluate(([d, k]) => window.mindloop!.pairQuestion(d as string, k as number), [date, i] as const)
    await expect(page.getByTestId('quiz-word')).toHaveText(q.word)
    if (i === indices[0]) await step?.(name)
    const pick = right ? q.answer : (q.options.find((o) => o !== q.answer) as string)
    await page.locator(`[data-glyph="${pick}"]`).click()
    // ждём, пока вопрос сменится или экран уйдёт дальше
    if (i !== indices[indices.length - 1]) await expect(page.getByTestId('quiz-word')).not.toHaveText(q.word)
  }
}

/** «Выйти» с подтверждением, потом «Продолжить» с того же места; ответы не потеряны и не изменились. */
export async function exitAndResume(page: Page, answered: number) {
  await page.getByRole('button', { name: 'Выйти' }).click()
  const dlg = page.getByTestId('exit-dialog')
  await expect(dlg).toContainText('Прогресс сохранится, продолжишь с этого места')
  await dlg.getByRole('button', { name: 'Остаться' }).click()
  await expect(dlg).toHaveCount(0)
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
  await expect(page.getByRole('button', { name: 'Продолжить' })).toBeVisible()
  const p = (await page.evaluate(() => window.mindloop!.save())).progress
  expect(p?.done).toBe(answered)
  await page.getByRole('button', { name: 'Продолжить' }).click()
}

export async function playDay(page: Page, date: string, opts: { yesterdayDate?: string; yesterdayRight?: boolean; step?: Step; wrongRounds?: number[]; exitAfterFind?: number; midnightAfterFind?: { at: number; next: string }; noSummary?: boolean } = {}) {
  const step = opts.step
  const first = !opts.yesterdayDate // в первый день у каждого задания есть «Как играть»
  await page.getByRole('button', { name: 'Играть' }).click()
  if (opts.yesterdayDate) {
    await quiz(page, opts.yesterdayDate, [0, 1, 2, 3, 4], opts.yesterdayRight ?? true, step, 'yesterday-quiz')
  }
  // Найди на месте
  await howto(page, first, step, 'find')
  for (let k = 0; k < 6; k++) {
    if (k === 0) await step?.('find-show')
    const grid = page.locator('[data-testid=find-grid][data-answer]')
    await expect(grid).toBeVisible()
    if (opts.exitAfterFind === k) await exitAndResume(page, k)
    if (opts.midnightAfterFind?.at === k) {
      await page.evaluate((d) => window.mindloop!.setDate(d), opts.midnightAfterFind.next) // наступила полночь по Минску
      await expect(grid).toBeVisible() // вызов не перезапустился
      expect((await page.evaluate(() => window.mindloop!.save())).progress?.done).toBe(k)
    }
    if (k === 0) await step?.('find-ask')
    const ans = Number(await grid.getAttribute('data-answer'))
    const wrong = opts.wrongRounds?.includes(k)
    await grid.locator('button').nth(wrong ? (ans + 1) % 9 : ans).click()
    if (k === 1) await step?.('find-feedback')
    await expect(grid).toHaveCount(0)
  }
  // Показ пар
  await howto(page, first, step, 'pairs')
  for (let k = 0; k < 5; k++) {
    if (k === 0) await step?.('pairs-show')
    await page.getByRole('button', { name: 'Дальше' }).click({ timeout: 5000 }).catch(() => {})
  }
  // Где мигнуло (Phaser)
  await howto(page, first, step, 'blink')
  for (let k = 0; k < 8; k++) {
    await page.waitForFunction(() => !!window.mindloop?.blinkTarget, null, { timeout: 8000 })
    if (k === 0) await step?.('blink')
    const t = await page.evaluate(() => window.mindloop!.blinkTarget!)
    await page.mouse.click(t.x, t.y)
    await page.waitForFunction(() => !window.mindloop?.blinkTarget)
  }
  // Счёт на лету
  await howto(page, first, step, 'count')
  for (let k = 0; k < 6; k++) {
    const expr = page.getByTestId('expr')
    await expect(expr).toBeVisible()
    const shown = ((await expr.textContent()) ?? '').replace(' = ?', '')
    if (k === 0) await step?.('count')
    const tk = shown.split(' ')
    let res = Number(tk[0])
    for (let i = 1; i < tk.length; i += 2) res = tk[i] === '+' ? res + Number(tk[i + 1]) : res - Number(tk[i + 1])
    await page.locator('.opts2 button', { hasText: new RegExp(`^${res}$`) }).click()
    await expect(page.locator('.opts2 button:disabled').first()).toBeVisible()
    if (k < 5) await expect(expr).not.toHaveText(`${shown} = ?`)
  }
  // Проверка первой пары
  await quiz(page, date, [0], true, step, 'recall')
  if (!opts.noSummary) await expect(page.getByTestId('summary')).toBeVisible()
}
