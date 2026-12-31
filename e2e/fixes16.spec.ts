// Версия 1.6: настройки, копия в облаке Telegram и поломки из полного разбора 22.12.2026.
import { expect, test, type Page } from '@playwright/test'
import { checkScreen, open } from './helpers.ts'

const D = '2026-12-23'
const day = (date: string) => ({ date, memorized: false, yesterday: null, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 6, total: 8 }, count: { correct: 5, total: 6 } } })
const inject = (page: Page, p: Record<string, unknown>) => page.evaluate((x) => window.mindloop!.inject(x as never), p)

/** Telegram понарошку с личным облаком: оно лежит в sessionStorage и переживает «новый телефон» (очистку localStorage). */
async function telegram(page: Page) {
  await page.route('**/*supabase.co/**', (r) => r.abort())
  await page.addInitScript(() => {
    const K = 'cloud:'
    ;(window as unknown as { Telegram: unknown }).Telegram = { WebApp: {
      colorScheme: 'light', themeParams: {}, ready() {}, expand() {}, onEvent() {}, isVersionAtLeast: () => true,
      BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} },
      CloudStorage: {
        getItem: (k: string, cb: (e: unknown, v: string) => void) => cb(null, sessionStorage.getItem(K + k) ?? ''),
        setItem: (k: string, v: string, cb?: (e: unknown, ok: boolean) => void) => { sessionStorage.setItem(K + k, v); sessionStorage.setItem('writes', `${Number(sessionStorage.getItem('writes')) + 1}`); cb?.(null, true) },
      },
    } }
  })
  await page.goto('./#tgWebAppData=1')
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
}

test('копия в облаке: включается сама, телефон сменился — прогресс предлагают вернуть и возвращают', async ({ page }) => {
  await telegram(page)
  await page.getByRole('button', { name: 'Сначала осмотреться' }).click()
  const key = 'mindloop.v1'
  await page.getByTestId('settings-open').click()
  await page.getByTestId('set-sound').click()
  const past = Object.fromEntries(['2026-11-01', '2026-11-02', '2026-11-03'].map((d) => [d, day(d)]))
  await page.evaluate(([k, d]) => { const s = JSON.parse(localStorage.getItem(k as string) as string); localStorage.setItem(k as string, JSON.stringify({ ...s, days: d, seenHowTo: { welcome: true } })) }, [key, past] as const)
  await page.reload()
  await expect(page.getByTestId('whats-new')).toContainText('копируется') // играл до этой версии: говорим, что копия теперь сама
  await page.getByTestId('settings-open').click()
  await expect(page.getByTestId('set-copy')).toContainText('3 дня вызова')
  await expect(page.getByTestId('set-copy')).toHaveAttribute('aria-checked', 'true')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.getByTestId('copy-offer')).toContainText('3 дня вызова')
  await page.getByTestId('copy-offer').getByRole('button', { name: 'Продолжить' }).click()
  await expect(page.getByTestId('copy-offer')).toHaveCount(0)
  expect(await page.evaluate((k) => Object.keys(JSON.parse(localStorage.getItem(k) as string).days).length, key)).toBe(3)
})

test('в облаке чужая копия: на главном экране спрашиваем, какую оставить', async ({ page }) => {
  await telegram(page)
  await page.getByRole('button', { name: 'Сначала осмотреться' }).click()
  const put = (dates: string[]) => page.evaluate(([d]) => { const s = JSON.parse(localStorage.getItem('mindloop.v1') as string); localStorage.setItem('mindloop.v1', JSON.stringify({ ...s, days: d, backup: null, backupAsked: false })) }, [Object.fromEntries(dates.map((d) => [d, day(d)]))] as const)
  await put(['2026-11-01', '2026-11-02', '2026-11-03'])
  await page.reload()
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('cloud:mindloop_copy'))).toContain('"days":3')
  await put(['2026-11-05'])
  await page.reload()
  await expect(page.getByTestId('copy-stopped')).toContainText('Выбери, какую оставить')
  await page.getByTestId('copy-stopped').getByRole('button').click()
  await page.getByTestId('copy-other').getByRole('button', { name: 'Взять из Telegram' }).click()
  await expect(page.getByTestId('copy-other')).toHaveCount(0)
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mindloop.v1') as string).days).length)).toBe(3)
})

/** Всё, что хранит игра: облако Telegram, сколько раз в него писали, и сохранение на телефоне. */
const stored = (page: Page) => page.evaluate(() => JSON.stringify([Object.entries({ ...sessionStorage }).sort(), localStorage.getItem('mindloop.v1')]))
const cloudHead = (page: Page) => page.evaluate(() => sessionStorage.getItem('cloud:mindloop_copy') ?? '')
const daysHere = (page: Page) => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mindloop.v1') as string).days).length)
/** Подложить сохранение и открыть игру заново. */
const relaunch = async (page: Page, over: Record<string, unknown>) => {
  await page.evaluate((o) => { const s = JSON.parse(localStorage.getItem('mindloop.v1') as string); localStorage.setItem('mindloop.v1', JSON.stringify({ ...s, ...o })) }, over)
  await page.reload()
}
const threeDays = Object.fromEntries(['2026-11-01', '2026-11-02', '2026-11-03'].map((d) => [d, day(d)]))

test('копию выключают только после вопроса: отмена ничего не пишет, прогресс на телефоне остаётся', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await telegram(page)
  await page.getByRole('button', { name: 'Сначала осмотреться' }).click()
  await relaunch(page, { days: threeDays, backup: null, backupAsked: false })
  await expect.poll(() => cloudHead(page)).toContain('"days":3')
  await page.getByTestId('settings-open').click()
  await page.waitForTimeout(4600) // своя отложенная запись (4 с после входа) прошла: дальше пишет только то, что нажмём
  const before = await stored(page)
  const toggle = page.getByTestId('set-copy'), dialog = page.getByTestId('copy-off-dialog')
  // три способа передумать: кнопка, Escape и повторное открытие с кнопкой
  for (const cancel of [() => dialog.getByRole('button', { name: 'Не выключать' }).click(), () => page.keyboard.press('Escape'), () => dialog.getByRole('button', { name: 'Не выключать' }).click()]) {
    await toggle.click()
    await expect(dialog).toContainText('Копия исчезнет из облака Telegram. Здесь прогресс останется')
    await checkScreen(page)
    expect(await stored(page)).toBe(before) // сам вопрос тоже ничего не пишет
    await cancel()
    await expect(dialog).toHaveCount(0)
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
  }
  await page.waitForTimeout(4600) // и отложенной записи отмена не оставила
  expect(await stored(page)).toBe(before)
  // подтвердил: своя копия убрана целиком, прогресс здесь на месте и после перезапуска
  await toggle.click()
  await page.getByTestId('copy-off-yes').click()
  await expect(dialog).toHaveCount(0)
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  expect(await page.evaluate(() => Object.entries({ ...sessionStorage }).filter(([k]) => k.startsWith('cloud:')).map(([, v]) => v).join(''))).toBe('')
  expect(await daysHere(page)).toBe(3)
  await page.reload()
  await page.getByTestId('settings-open').click()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  expect(await daysHere(page)).toBe(3)
})

test('облако молчит: выключение не притворяется, копия и прогресс на месте', async ({ page }) => {
  await telegram(page)
  await page.getByRole('button', { name: 'Сначала осмотреться' }).click()
  await relaunch(page, { days: threeDays, backup: null, backupAsked: false })
  await expect.poll(() => cloudHead(page)).toContain('"days":3')
  await page.getByTestId('settings-open').click()
  const head = await cloudHead(page)
  await page.evaluate(() => { (window as unknown as { Telegram: { WebApp: { CloudStorage: { getItem: unknown } } } }).Telegram.WebApp.CloudStorage.getItem = (_k: string, cb: (e: unknown, v: string) => void) => cb('нет связи', '') })
  await page.getByTestId('set-copy').click()
  await page.getByTestId('copy-off-yes').click()
  await expect(page.getByTestId('copy-off-dialog')).toHaveCount(0)
  await expect(page.getByTestId('set-copy')).toHaveAttribute('aria-checked', 'true')
  expect(await cloudHead(page)).toBe(head)
  expect(await daysHere(page)).toBe(3)
})

test('в облаке копия другого телефона: выключение её не трогает, кнопки выбора понятные', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await telegram(page)
  await page.getByRole('button', { name: 'Сначала осмотреться' }).click()
  await relaunch(page, { days: threeDays, backup: null, backupAsked: false })
  await expect.poll(() => cloudHead(page)).toContain('"days":3')
  const foreign = await page.evaluate(() => JSON.stringify(Object.entries({ ...sessionStorage }).filter(([k]) => k.startsWith('cloud:')).sort()))
  await relaunch(page, { days: { '2026-11-05': day('2026-11-05') }, backup: { id: 'etot-telefon' } })
  await page.getByTestId('settings-open').click()
  const choice = page.getByTestId('copy-other')
  await expect(choice).toContainText('На этом телефоне — 1 день вызова')
  await expect(choice.getByRole('button')).toHaveText(['Взять из Telegram', /Оставить с\s*телефона/])
  await checkScreen(page)
  await page.getByTestId('set-copy').click()
  await expect(page.getByTestId('copy-off-dialog')).toContainText('Копия с другого телефона останется в Telegram')
  await checkScreen(page)
  await page.getByTestId('copy-off-yes').click()
  await expect(page.getByTestId('set-copy')).toHaveAttribute('aria-checked', 'false')
  expect(await page.evaluate(() => JSON.stringify(Object.entries({ ...sessionStorage }).filter(([k]) => k.startsWith('cloud:')).sort()))).toBe(foreign)
  expect(await daysHere(page)).toBe(1)
})

test('«Начать с чистого листа»: сначала вопрос, потом прогресса нет', async ({ page }) => {
  await open(page, D)
  await inject(page, { days: { '2026-12-22': day('2026-12-22') } })
  await page.getByTestId('settings-open').click()
  await page.getByTestId('erase').click()
  await page.getByTestId('erase-dialog').getByRole('button', { name: 'Не стирать' }).click()
  expect(Object.keys((await page.evaluate(() => window.mindloop!.save())).days)).toHaveLength(1)
  await page.getByTestId('erase').click()
  await page.getByTestId('erase-yes').click()
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
  expect(Object.keys((await page.evaluate(() => window.mindloop!.save())).days)).toHaveLength(0)
})

test('«Найди на месте»: поле не прыгает, когда вместо «Запоминай» появляется вопрос', async ({ page }) => {
  await open(page, D, '&speed=0.5')
  await inject(page, { seenHowTo: { find: true } })
  await page.getByRole('button', { name: 'Играть' }).click()
  const grid = page.getByTestId('find-grid')
  await grid.waitFor()
  const before = (await grid.boundingBox())!.y
  await page.locator('[data-testid=find-grid][data-answer]').waitFor()
  expect(Math.abs((await grid.boundingBox())!.y - before)).toBeLessThan(1)
})

for (const [w, h] of [[390, 780], [375, 620], [360, 640]] as const) for (const scheme of ['light', 'dark'] as const) {
  test(`главный и настройки на ${w}×${h}, ${scheme === 'light' ? 'светлая' : 'тёмная'}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    await page.emulateMedia({ colorScheme: scheme })
    await open(page, D)
    await expect(page.getByRole('button', { name: 'Играть' })).toBeInViewport({ ratio: 1 })
    await checkScreen(page)
    await page.getByTestId('settings-open').click()
    await checkScreen(page)
    await page.getByTestId('erase').click()
    await expect(page.getByTestId('erase-yes')).toBeInViewport({ ratio: 1 })
  })
}
