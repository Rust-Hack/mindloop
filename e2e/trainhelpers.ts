import { expect, type Page } from '@playwright/test'

/** Попыток в подходе на уровне 4 (старт). */
export const ROUNDS: Record<string, number> = { find: 10, blink: 10, shift: 20, count: 10, next: 10, order: 5, palace: 6 }

/** Ряд фигур, где меняются и форма, и цвет: самый высокий разбор. */
export const GLYPH_ROW = { kind: 'glyph', shown: ['square-blue', 'star-purple', 'square-green', 'star-blue', 'square-purple', 'star-green'], options: ['square-purple', 'star-purple', 'square-blue', 'star-blue'], answer: 'square-blue', shapes: ['square', 'star'], colors: ['blue', 'purple', 'green'] }

/** Новое занятие: выбрать полное или короткое (начатое продолжается без выбора). */
export async function beginTraining(page: Page, format: 'full' | 'short' = 'full') {
  await page.getByTestId('train-start').click()
  await page.getByTestId(`format-${format}`).click()
  await expect(page.getByTestId('block-intro')).toBeVisible()
}

/** Нажать «Начать блок», закрыть «Как играть», если есть. */
export async function startBlock(page: Page) {
  await page.getByRole('button', { name: 'Начать блок' }).click()
  const first = page.locator('[data-testid=howto], [data-testid=training-play]').first()
  await first.waitFor()
  const h = page.getByTestId('howto')
  if (await h.isVisible()) await h.getByRole('button', { name: 'Понятно' }).click()
  await expect(page.getByTestId('training-play')).toBeVisible()
}

/** Ответить на n попыток задания тренировки; `wrong` — неверно ли отвечать на каждую (или на попытки из списка). */
export async function answerSet(page: Page, task: string, n: number, wrong: boolean | number[] = false) {
  const isWrong = (k: number) => (Array.isArray(wrong) ? wrong.includes(k) : wrong)
  for (let k = 0; k < n; k++) {
    if (task === 'find') {
      const grid = page.locator('[data-testid=find-grid][data-answer]')
      await expect(grid).toBeVisible({ timeout: 15_000 })
      const ans = Number(await grid.getAttribute('data-answer'))
      const cells = await grid.locator('button').count()
      await grid.locator('button').nth(isWrong(k) ? (ans + 1) % cells : ans).click()
      await expect(grid).toHaveCount(0)
    } else if (task === 'shift') {
      const el = page.locator('[data-testid=shift][data-answer]')
      await el.waitFor({ timeout: 15_000 })
      const a = await el.getAttribute('data-answer')
      const side = isWrong(k) ? (a === 'left' ? 'right' : 'left') : a
      await page.locator(`[data-side=${side}]`).click()
      await expect(el).toHaveCount(0)
    } else if (task === 'next') {
      const el = page.locator('[data-testid=next][data-answer]')
      await el.waitFor({ timeout: 15_000 })
      const a = (await el.getAttribute('data-answer')) as string
      const opts = page.locator('[data-option]')
      const all = await opts.evaluateAll((els) => els.map((e) => e.getAttribute('data-option') as string))
      const pick = isWrong(k) ? (all.find((o) => o !== a) as string) : a
      await page.locator(`[data-option="${pick}"]`).click()
      await expect(el).toHaveCount(0)
      if (isWrong(k)) await page.getByRole('button', { name: 'Понятно, дальше' }).click() // после ошибки игра объясняет правило; следующий вопрос — сразу
    } else if (task === 'order') {
      const el = page.locator('[data-testid=order][data-answer]')
      await el.waitFor({ timeout: 20_000 })
      const seq = ((await el.getAttribute('data-answer')) as string).split(',').map(Number)
      if (isWrong(k)) {
        const bad = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((c) => c !== seq[0]) as number
        await page.locator(`[data-cell="${bad}"]`).click()
      } else for (const c of seq) await page.locator(`[data-cell="${c}"]`).click()
      await expect(el).toHaveCount(0)
    } else if (task === 'palace') {
      const el = page.locator('[data-testid=palace-q][data-answer]')
      await el.waitFor({ timeout: 30_000 })
      const a = (await el.getAttribute('data-answer')) as string
      const opts = await el.locator('.opt').allTextContents()
      const pick = isWrong(k) ? (opts.find((o) => o !== a) as string) : a
      await el.locator('.opt', { hasText: new RegExp(`^${pick}$`) }).click()
      await expect(el).toHaveCount(0)
    } else if (task === 'count') {
      const expr = page.getByTestId('expr')
      await page.locator('.opts2 button:enabled').first().waitFor({ timeout: 15_000 }) // на стыке подходов ещё виден прошлый, уже отвеченный пример
      const shown = ((await expr.textContent()) ?? '').replace(' = ?', '')
      const tk = shown.split(' ')
      let res = Number(tk[0])
      for (let i = 1; i < tk.length; i += 2) res = tk[i] === '+' ? res + Number(tk[i + 1]) : res - Number(tk[i + 1])
      const opts = await page.locator('.opts2 button').allTextContents()
      const pick = isWrong(k) ? (opts.find((o) => Number(o) !== res) as string) : String(res)
      await page.locator('.opts2 button', { hasText: new RegExp(`^${pick}$`) }).click()
      await expect(page.locator('.opts2 button:disabled').first()).toBeVisible()
      if (k < n - 1) await expect(expr).not.toHaveText(`${shown} = ?`)
    } else if (task === 'blink') {
      await page.waitForFunction(() => !!window.mindloop?.blinkTarget, null, { timeout: 15_000 })
      const t = await page.evaluate(() => window.mindloop!.blinkTarget!)
      if (isWrong(k)) await page.mouse.click(t.x + 400 > 1000 ? t.x - 160 : t.x + 160, t.y)
      else await page.mouse.click(t.x, t.y)
      await page.waitForFunction(() => !window.mindloop?.blinkTarget)
    }
  }
}

/** Реальные ответы подхода: то, что записано в ходе. */
export const session = async (page: Page) => (await page.evaluate(() => window.mindloop!.save())).training.session

/** Открыть главный экран с готовым замером, чтобы тренировка не начиналась с него. */
export async function withProbe(page: Page) {
  await page.evaluate(() => window.mindloop!.inject({ probes: [{ date: '2026-11-20', index: 0, stop: { acc: 90, rt: 500, hits: 0, misses: 0, falseAlarms: 0, total: 70 }, rulefind: { acc: 80, secs: 20, hits: 0, falsePicks: 0, missed: 0, targets: 25, boards: 5 }, back: { span: 5, tries: 7 } }] }))
}
