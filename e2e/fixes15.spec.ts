// Поломки, найденные разбором 22.12.2026 (версия 1.5): по одной проверке на каждую.
import { expect, test, type Page } from '@playwright/test'
import { answerBlink, countTaken, open } from './helpers.ts'

const saved = (page: Page) => page.evaluate(() => window.mindloop!.save())
const inject = (page: Page, p: Record<string, unknown>) => page.evaluate((x) => window.mindloop!.inject(x as never), p)
const seenHowTo = { find: true, blink: true, count: true, capsule: true, stop: true, rulefind: true, back: true }
const all = (n: number) => ({ correct: n, total: n })
const at = (date: string, n: number, done = 0, tasks = {}) => ({ v: 2, date, hadYesterday: false, n, done, correct: done, tasks, yesterday: null })
/** Telegram понарошку: тема и системная «Назад». Настоящая сеть закрыта. */
async function telegram(page: Page, scheme: 'light' | 'dark') {
  await page.route('**/*supabase.co/**', (r) => r.abort())
  await page.addInitScript((colorScheme) => {
    const w = window as unknown as { back: { shown: boolean; press: () => void } }
    let cb = () => {}
    w.back = { shown: false, press: () => cb() }
    const themeParams = colorScheme === 'dark' ? { bg_color: '#17212b', text_color: '#f5f5f5', hint_color: '#8a9ba8', secondary_bg_color: '#232e3c' } : { bg_color: '#ffffff', text_color: '#000000', hint_color: '#707579', secondary_bg_color: '#f3f3f3' }
    ;(window as unknown as { Telegram: unknown }).Telegram = { WebApp: { colorScheme, themeParams, ready() {}, expand() {}, onEvent() {}, BackButton: { show() { w.back.shown = true }, hide() { w.back.shown = false }, onClick(f: () => void) { cb = f }, offClick() { cb = () => {} } } } }
  }, scheme)
  await page.goto('./#tgWebAppData=1')
  await page.getByRole('button', { name: 'Сначала осмотреться' }).click()
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
}
const back = (page: Page) => page.evaluate(() => (window as unknown as { back: { shown: boolean; press: () => void } }).back.press())
const shown = (page: Page) => page.evaluate(() => (window as unknown as { back: { shown: boolean } }).back.shown)

for (const [phone, tg, accent] of [['dark', 'light', '#087670'], ['light', 'dark', '#55decc']] as const) {
  test(`тема телефона ${phone}, тема Telegram ${tg}: цвет надписей — по теме Telegram`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: phone })
    await telegram(page, tg)
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())).toBe(accent)
  })
}

test('системная «Назад»: в вызове открывает и закрывает окно выхода, на «Как играть» и в «Моём пути» ведёт на главный', async ({ page }) => {
  await telegram(page, 'light')
  await page.getByRole('button', { name: 'Играть' }).click()
  await page.getByTestId('howto').waitFor()
  expect(await shown(page)).toBe(true)
  await back(page)
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
  expect(await shown(page)).toBe(false)
  await page.getByRole('button', { name: /Играть|Продолжить/ }).click()
  await page.getByTestId('howto').getByRole('button', { name: 'Понятно' }).click()
  await page.getByTestId('find-grid').waitFor()
  await back(page)
  await expect(page.getByTestId('exit-dialog')).toBeVisible()
  await back(page)
  await expect(page.getByTestId('exit-dialog')).toHaveCount(0)
  await back(page)
  await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
  await page.getByRole('button', { name: 'Мой путь' }).click()
  await back(page)
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
})

test('системная «Назад» закрывает окно, а не экран под ним', async ({ page }) => {
  await telegram(page, 'light')
  await page.getByTestId('settings-open').click()
  await page.getByTestId('set-report').click()
  await expect(page.getByTestId('report-dialog')).toBeVisible()
  await back(page)
  await expect(page.getByTestId('report-dialog')).toHaveCount(0)
  await expect(page.getByTestId('settings')).toBeVisible()
  await back(page)
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
})

test('память телефона полна на последнем ответе: итог показан с предупреждением, «Сохранить ещё раз» срабатывает', async ({ page }) => {
  await open(page, '2026-12-21', '&persist=1')
  await inject(page, { seenHowTo, progress: at('2026-12-21', 3, 5, { find: all(6), blink: all(8) }) })
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await page.getByTestId('expr').waitFor()
  await page.evaluate(() => { const p = Storage.prototype as unknown as { real?: unknown; setItem: unknown }; p.real = p.setItem; p.setItem = () => { throw new Error('полно') } })
  await page.locator('.opts2 button').first().click()
  await expect(page.getByTestId('summary')).toBeVisible()
  await expect(page.getByTestId('save-lost')).toBeVisible()
  await page.evaluate(() => { const p = Storage.prototype as unknown as { real?: unknown; setItem: unknown }; p.setItem = p.real })
  await page.getByRole('button', { name: 'Сохранить ещё раз' }).click()
  await expect(page.getByTestId('save-lost')).toHaveCount(0)
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mindloop.v1') as string).days))).toEqual(['2026-12-21'])
})

test('включил друзей при медленной сети и ушёл играть: игру не прерываем', async ({ page }) => {
  await page.route('**/*supabase.co/**', async (r) => {
    await new Promise((x) => setTimeout(x, 1200))
    await r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: '{"status":"ok","name":"А","invite":"abcdef0123","rows":[]}' }).catch(() => {})
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Сначала осмотреться' }).click()
  await page.getByTestId('friends-open').click()
  await page.getByRole('button', { name: 'Включить' }).click()
  await page.getByTestId('friends').waitFor()
  await page.getByRole('button', { name: 'Назад' }).click()
  await page.getByRole('button', { name: 'Играть' }).click()
  await page.getByTestId('howto').waitFor()
  await page.waitForTimeout(5000)
  await expect(page.getByTestId('howto')).toBeVisible()
})

test('замер, «Найди по правилу»: двойное «Готово» не сдаёт следующую доску пустой', async ({ page }) => {
  await open(page, '2026-12-07')
  const probe = { kind: 'probe', id: 'p', startedOn: '2026-12-07', seed: 'probe', plan: ['stop', 'rulefind', 'back'], block: 1, set: 0, done: 0, correct: 0, blockFrom: 1, blockCorrect: 0, blockTotal: 0, log: [], partial: {} }
  await page.evaluate(([p, h]) => { const t = window.mindloop!.save().training; window.mindloop!.inject({ seenHowTo: h, training: { ...t, probe: p } } as never) }, [probe, seenHowTo] as const)
  await page.getByTestId('probe-start').click()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  await page.getByTestId('rulefind').waitFor()
  for (const c of await page.locator('[data-target="1"]').all()) await c.click()
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent === 'Готово') as HTMLButtonElement; b.click(); b.click() })
  await expect(page.getByTestId('rulefind')).toContainText('Доска 2 из 5')
  await expect(page.getByRole('button', { name: 'Готово' })).toBeDisabled()
})

test('капсулу открыли и вышли до ответа: через неделю она на месте', async ({ page }) => {
  await open(page, '2026-12-22', '&clock=20:00')
  const p = (word: string, glyph: string) => ({ word, glyph })
  await inject(page, { capsule: { id: 'a', day: '2026-12-21', madeOn: '2026-12-21', madeAt: Date.parse('2026-12-21T19:00:00+03:00'), pairs: [p('маяк', 'star-blue'), p('гриб', 'star-red'), p('лес', 'circle-red')], answers: [], hintNow: false, forecast: null } })
  await page.getByRole('button', { name: 'Открыть капсулу' }).click()
  await page.getByTestId('capsule-word').waitFor()
  await page.getByRole('button', { name: 'Выйти' }).click()
  await page.evaluate(() => window.mindloop!.setDate('2026-12-31'))
  await page.getByRole('button', { name: 'Продолжить капсулу' }).click()
  await expect(page.getByTestId('capsule-word')).toHaveText('маяк')
})

test('старый день вне зачёта через полночь: начатый вызов другого дня остаётся', async ({ page }) => {
  await open(page, '2026-12-22')
  await inject(page, { seenHowTo, progress: at('2026-12-22', 0, 3), old: at('2026-12-21', 3, 4, { find: all(6), blink: all(8) }) })
  await page.getByRole('button', { name: 'Доиграть вне зачёта' }).click()
  await page.getByTestId('expr').waitFor()
  await page.evaluate(() => window.mindloop!.setDate('2026-12-23'))
  for (let k = 0; k < 2; k++) {
    const t = (await page.getByTestId('expr').textContent()) as string
    await page.locator('.opts2 button:enabled').first().click()
    await countTaken(page, t)
    if (k === 0) await expect(page.getByTestId('expr')).not.toHaveText(t)
  }
  await expect(page.getByTestId('old-result')).toBeVisible()
  expect(await saved(page)).toMatchObject({ progress: { date: '2026-12-22', done: 3 }, old: null })
})

test('имя сменил без связи: честно пишем и досылаем, когда связь появилась', async ({ page }) => {
  await open(page, '2026-12-01', '&net=mock&tgname=Аня')
  await page.getByTestId('friends-open').click()
  await page.getByRole('button', { name: 'Включить' }).click()
  await expect(page.getByTestId('friend-row').first()).toContainText('Аня')
  await page.evaluate(() => window.mindloop!.net!.offline(true))
  await page.getByTestId('name-edit').click()
  await page.getByTestId('name-input').fill('Новое')
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByTestId('friends')).toContainText('друзья увидят новое имя, когда она появится')
  expect((await saved(page)).friends).toMatchObject({ name: 'Новое', nameDue: true })
  await page.evaluate(() => window.mindloop!.net!.offline(false))
  await page.getByRole('button', { name: 'Повторить' }).click()
  await expect(page.getByTestId('friend-row').first()).toContainText('Новое')
  expect((await saved(page)).friends.nameDue).toBeUndefined()
})

test('окно «Выйти?»: Tab ходит только внутри него, Escape закрывает', async ({ page }) => {
  await open(page, '2026-12-21')
  await inject(page, { seenHowTo, progress: at('2026-12-21', 3, 0) })
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await page.getByRole('button', { name: 'Выйти' }).click()
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press(i < 4 ? 'Tab' : 'Shift+Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('.modal') && document.activeElement.tagName)).toBe('BUTTON')
  }
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('exit-dialog')).toHaveCount(0)
})

test('«Где мигнуло»: верно, только если совпали знак и место; играется с клавиатуры; день помечен новыми правилами', async ({ page }) => {
  await open(page, '2026-12-21')
  await inject(page, { seenHowTo, progress: at('2026-12-21', 2, 0, { find: all(6) }) })
  await page.getByRole('button', { name: 'Продолжить' }).click()
  const got = async () => { const p = (await saved(page)).progress; return [p?.done, p?.correct] }
  await answerBlink(page, 'sign')
  expect(await got()).toEqual([1, 0])
  await answerBlink(page, 'place')
  expect(await got()).toEqual([2, 0])
  const el = page.locator('[data-testid=blink][data-answer]')
  await el.waitFor()
  const [sign, spot] = ((await el.getAttribute('data-answer')) as string).split(':')
  await page.locator(`[data-sign="${sign}"]`).focus()
  await page.keyboard.press('Enter')
  await page.locator(`[data-spot="${spot}"]`).focus()
  await page.keyboard.press('Enter')
  expect(await got()).toEqual([3, 1])
  for (let k = 3; k < 8; k++) await answerBlink(page)
  await expect.poll(async () => (await saved(page)).progress).toMatchObject({ n: 3, blinkGen: 2, tasks: { blink: { correct: 6, total: 8 } } })
})

test('проба «Где мигнуло» ничего не пишет в вызов', async ({ page }) => {
  await open(page, '2026-12-21')
  await inject(page, { seenHowTo: { ...seenHowTo, blink: false }, progress: at('2026-12-21', 2, 0, { find: all(6) }) })
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await page.getByRole('button', { name: 'Сначала попробовать' }).click()
  await answerBlink(page)
  await answerBlink(page)
  expect((await saved(page)).progress?.done).toBe(0)
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  await answerBlink(page)
  expect((await saved(page)).progress?.done).toBe(1)
})

test('сохранение прошлой версии: уровень «Где мигнуло» начинается заново, остальное цело, правила покажем ещё раз', async ({ page }) => {
  const old = { v: 1, schema: 7, days: { '2026-12-20': { date: '2026-12-20', memorized: false, yesterday: null, tasks: { find: all(6), blink: all(8), count: all(6) } } }, seenHowTo: { find: true, blink: true }, training: { levels: { find: 7, blink: 12 }, acc: { blink: { c: 3, t: 5 } }, trials: { blink: { q: 14, s: 12 } }, blocks: [{ date: '2026-12-20', task: 'blink', level: 12, correct: 9, total: 10 }], days: [1, 3, 6] } }
  await page.addInitScript((raw) => localStorage.setItem('mindloop.v1', raw), JSON.stringify(old))
  await page.goto('./?test=1&persist=1&date=2026-12-21')
  const s = await saved(page)
  expect(s.training.levels).toEqual({ find: 7 })
  expect(s.training).toMatchObject({ acc: {}, trials: {} })
  expect(s.training.blocks).toHaveLength(1)
  expect(s.seenHowTo).toEqual({ find: true })
  expect(s.days['2026-12-20']?.tasks.blink).toEqual(all(8))
})
