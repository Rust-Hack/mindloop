// Задания стоят на месте: от вопроса к ответу ничего не прыгает и не уезжает за край, на обычном и на самом маленьком телефоне.
import { expect, test } from '@playwright/test'
import { open } from './helpers.ts'
import { startBlock, withProbe } from './trainhelpers.ts'

const D = '2026-12-21'
const L = 16
const seenHowTo = { find: true, blink: true, count: true, shift: true, next: true, order: true, palace: true, capsule: true }
const levels = { find: L, blink: L, shift: L, count: L, next: L, order: L }
const training = { levels, acc: {}, trials: {}, fitNo: {}, blocks: [], days: [1, 3, 6], done: [], short: [], lastPlan: [], session: null, probe: null }

for (const [w, h] of [[320, 568], [360, 640], [390, 780]] as const) for (const [id, spot] of [['next', '.opts2'], ['order', '.order-grid'], ['find', '.find-grid'], ['shift', '.shift-opts']] as const) {
  test(`${id} на ${w}×${h}: весь подход без сдвигов и прокрутки, и после итога подхода тоже`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    await open(page, D, `&plan=${id},count`)
    await withProbe(page)
    await page.evaluate((x) => window.mindloop!.inject(x as never), { training, seenHowTo })
    await page.getByTestId('train-start').click()
    await page.getByTestId('format-short').click()
    await startBlock(page)
    // Играем наугад прямо в странице и на каждом шаге смотрим, где стоит поле с ответами.
    const seen = await page.evaluate(async ([sel, task]) => {
      const out: Record<string, { min: number; max: number; over: number }> = {}
      const t0 = Date.now()
      while (Date.now() - t0 < 20_000) {
        const main = document.querySelector(`[data-testid=training-play][data-task=${task}]`)
        if (!main) break
        const el = main.querySelector(sel as string)
        if (el) {
          const y = Math.round(el.getBoundingClientRect().top + window.scrollY)
          const k = main.querySelector('.ladder-note') ? 'второй' : 'первый'
          const s = (out[k] ??= { min: y, max: y, over: 0 })
          s.min = Math.min(s.min, y); s.max = Math.max(s.max, y)
          s.over = Math.max(s.over, document.documentElement.scrollHeight - window.innerHeight)
        }
        const why = main.querySelector<HTMLButtonElement>('.explain button')
        const all = [...main.querySelectorAll<HTMLButtonElement>('.task button:not(:disabled)')]
        ;(why ?? all[Math.floor(Math.random() * all.length)])?.click()
        await new Promise((r) => setTimeout(r, 20))
      }
      return out
    }, [spot, id] as const)
    expect(Object.keys(seen).length).toBeGreaterThan(0)
    for (const [k, s] of Object.entries(seen)) {
      expect(s.max - s.min, `${k} подход: сдвиг`).toBeLessThanOrEqual(1)
      expect(s.over, `${k} подход: прокрутка`).toBeLessThanOrEqual(0)
    }
  })
}
