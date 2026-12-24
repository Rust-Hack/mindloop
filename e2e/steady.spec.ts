// Задания стоят на месте: от вопроса к ответу ничего не прыгает и не уезжает за край, на обычном и на самом маленьком телефоне.
import { expect, test } from '@playwright/test'
import { open } from './helpers.ts'
import { startBlock, withProbe } from './trainhelpers.ts'

const D = '2026-12-21'
const L = 16
const seenHowTo = { find: true, blink: true, count: true, shift: true, next: true, order: true, palace: true, capsule: true }
const levels = { find: L, blink: L, shift: L, count: L, next: L, order: L }
const training = { levels, acc: {}, trials: {}, fitNo: {}, blocks: [], days: [1, 3, 6], done: [], short: [], lastPlan: [], session: null, probe: null }

for (const [w, h] of [[320, 568], [360, 640], [390, 780]] as const) for (const [id, spot] of [['count', '.opts2'], ['next', '.opts2'], ['order', '.order-grid'], ['find', '.find-grid'], ['shift', '.shift-opts']] as const) {
  test(`${id} на ${w}×${h}: весь подход без сдвигов и прокрутки, и после итога подхода тоже`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    await open(page, D, `&plan=${id},${id === 'count' ? 'find' : 'count'}`)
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

test('Счёт из четырёх чисел: пример в одну строку на любом телефоне, даже самый длинный', async ({ page }) => {
  await open(page, D, '&plan=count,find')
  await withProbe(page)
  await page.evaluate((x) => window.mindloop!.inject(x as never), { training: { ...training, levels: { ...levels, count: 20 } }, seenHowTo })
  await page.getByTestId('train-start').click()
  await page.getByTestId('format-short').click()
  await startBlock(page)
  const expr = page.getByTestId('expr')
  await expr.evaluate((e) => { e.textContent = '100 + 77 \u2212 91 + 40 = ?' })
  for (const [w, h] of [[320, 568], [360, 640], [390, 780], [430, 932]] as const) {
    await page.setViewportSize({ width: w, height: h })
    const m = await expr.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return { lines: r.getClientRects().length, over: e.scrollWidth - e.clientWidth, size: parseFloat(getComputedStyle(e).fontSize) } })
    expect(m.lines, `${w}`).toBe(1)
    expect(m.over).toBeLessThanOrEqual(0)
    expect(m.size).toBeGreaterThanOrEqual(24)
  }
})

test('в Telegram на телефоне экран закрепляется прямо, а открытый боком ждёт поворота', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { locks: string[]; Telegram: unknown }
    w.locks = []
    w.Telegram = { WebApp: { platform: 'android', isFullscreen: true, colorScheme: 'light', themeParams: {}, isVersionAtLeast: () => true, ready() {}, expand() {}, onEvent() {}, lockOrientation() { w.locks.push(innerWidth < innerHeight ? 'прямо' : 'боком') }, BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} } } }
  })
  await page.setViewportSize({ width: 780, height: 390 })
  await page.route('**/*supabase.co/**', (r) => r.abort())
  await page.goto('./#tgWebAppData=1') // без тестового режима: в нём Telegram не подключается
  await expect(page.locator('main')).toBeVisible()
  const locks = () => page.evaluate(() => (window as unknown as { locks: string[] }).locks)
  expect(await locks()).toEqual([])
  await page.setViewportSize({ width: 390, height: 780 })
  await expect.poll(locks).toEqual(['прямо'])
  await page.setViewportSize({ width: 390, height: 600 })
  expect(await locks()).toEqual(['прямо'])
})

for (const [w, h] of [[320, 568], [360, 640], [390, 780]] as const) test(`капсула на ${w}×${h}: пары не прыгают при любом тексте и помещаются без прокрутки`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h })
  await open(page, D)
  await page.evaluate((s) => window.mindloop!.inject({ seenHowTo: s, progress: { v: 2, date: '2026-12-21', hadYesterday: false, n: 1, done: 0, correct: 0, tasks: { find: { correct: 6, total: 6 } }, yesterday: null } }), seenHowTo)
  await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await expect(page.getByTestId('capsule-show')).toBeVisible()
  const seen = await page.evaluate(() => ['У часов нет стрелок: вместо циферблата фиолетовый шестиугольник.', 'Эта пара вернулась из прошлой капсулы. Придумай для неё сцену.', 'Придумай свою сцену: как это связано?'].map((t) => {
    document.querySelector('.scene')!.textContent = t
    return { top: Math.round(document.querySelector('.prompt')!.getBoundingClientRect().top), over: document.documentElement.scrollHeight - window.innerHeight }
  }))
  expect(new Set(seen.map((x) => x.top)).size).toBe(1)
  expect(Math.max(...seen.map((x) => x.over))).toBeLessThanOrEqual(0)
})
