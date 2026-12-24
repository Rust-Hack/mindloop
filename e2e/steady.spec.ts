// Задания стоят на месте: от вопроса к ответу ничего не прыгает и не уезжает за край, на обычном и на самом маленьком телефоне.
import { expect, test } from '@playwright/test'
import { COLORS, SHAPES, colorName, shapeName } from '../src/lib/glyphs.ts'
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

test('«Что дальше»: объяснение любого ряда фигур помещается в своё место и ничего не сдвигает', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await open(page, D)
  const lines = (names: readonly string[], text: (x: string[]) => string) => names.flatMap((a) => names.filter((b) => b !== a).flatMap((b) => [[a, b], ...names.filter((c) => c !== a && c !== b).map((c) => [a, b, c])])).map(text)
  // те же фразы, что в explainNext (их начало сторожит tasks-gen.test.ts)
  const a = lines(SHAPES.map(shapeName), (x) => `Форма по кругу: ${x.join(', ')}.`)
  const b = lines(COLORS.map(colorName), (x) => `Цвет по кругу: ${x.join(', ')}.`)
  const m = await page.evaluate(([one, two]) => {
    const root = document.createElement('div')
    root.style.cssText = 'position:absolute;left:0;top:0;width:288px'
    root.innerHTML = '<div class="task center" data-testid="next"><div class="explain-slot"><div class="explain"><p></p><p></p><button class="btn">Понятно, дальше</button></div></div></div>'
    document.body.append(root)
    const box = root.querySelector('.explain') as HTMLElement
    const [p, q] = [...root.querySelectorAll('p')] as unknown as [HTMLElement, HTMLElement]
    const longest = (el: HTMLElement, list: string[]) => list.map((t) => { el.textContent = t; return [el.offsetHeight, t] as const }).sort((x, y) => y[0] - x[0])[0]![1]
    const [t1, t2] = [longest(p, one!), longest(q, two!)]
    p.textContent = t1
    q.textContent = t2
    return { height: box.offsetHeight, room: parseFloat(getComputedStyle(root.querySelector('.explain-slot') as Element).minHeight), t1, t2 }
  }, [a, b])
  expect(m.height, `${m.t1} ${m.t2}`).toBeLessThanOrEqual(m.room)
})

const row = { kind: 'glyph', shown: ['hexagon-purple', 'triangle-orange', 'square-green', 'hexagon-purple', 'triangle-orange', 'square-green'], options: ['hexagon-purple', 'hexagon-red', 'star-purple', 'circle-blue'], answer: 'hexagon-purple', shapes: ['hexagon', 'triangle', 'square'], colors: ['purple', 'orange', 'green'] }
const REVIEWS = { счёт: { level: 20, picked: '45', count: { terms: [86, 27, 14, 38], ops: ['−', '+', '−'], answer: 35, options: [35, 45, 36, 34] } }, фигуры: { level: 19, picked: 'hexagon-red', next: row } }
for (const [w, h] of [[320, 568], [390, 780]] as const) for (const [name, miss] of Object.entries(REVIEWS)) {
  test(`«Разобрать ошибку», ${name}, ${w}×${h}: после ответа пример и кнопки не сдвигаются`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    await open(page, D)
    await page.evaluate(() => window.mindloop!.loadDemo(true))
    await page.evaluate((m) => window.mindloop!.inject({ misses: [m] } as never), { id: 'm', date: D, from: 'day', late: false, ...miss })
    await page.getByTestId('review-start').click()
    await page.getByRole('button', { name: 'Попробовать похожий' }).click()
    const top = () => page.evaluate(() => ({ row: document.querySelector('[data-testid=review-expr], .seq')!.getBoundingClientRect().top + window.scrollY, opts: document.querySelector('.opts2')!.getBoundingClientRect().top + window.scrollY, over: document.documentElement.scrollHeight - window.innerHeight }))
    for (const right of [false, true, false]) {
      const q = page.locator('[data-testid=review-q][data-answer]')
      const ans = await q.getAttribute('data-answer')
      const before = await top()
      await page.locator(right ? `[data-option="${ans}"]` : `[data-option]:not([data-option="${ans}"])`).first().click()
      const next = page.getByRole('button', { name: /^(Дальше|Итог)$/ })
      await expect(next).toBeVisible()
      const after = await top()
      expect(Math.abs(after.row - before.row)).toBeLessThanOrEqual(1)
      expect(Math.abs(after.opts - before.opts)).toBeLessThanOrEqual(1)
      expect(after.over).toBeLessThanOrEqual(0)
      await next.click()
    }
  })
}
