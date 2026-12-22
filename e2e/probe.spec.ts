import { expect, test, type Page } from '@playwright/test'
import { open, watchErrors } from './helpers.ts'

const D0 = '2026-12-07'

const high = { stop: { acc: 100, rt: 1, hits: 49, misses: 0, falseAlarms: 0, total: 70 }, rulefind: { acc: 100, secs: 0.1, hits: 25, falsePicks: 0, missed: 0, targets: 25, boards: 5 }, back: { span: 12, tries: 12 } }

async function playStop(page: Page, tapStop = false) {
  await expect(page.getByTestId('stop')).toBeVisible()
  await page.evaluate((tapAll) => new Promise<void>((res) => {
    const t = setInterval(() => {
      const st = document.querySelector('.stop-stage')
      if (!st) { clearInterval(t); res(); return }
      const go = st.getAttribute('data-go')
      if (go === 'true' || (tapAll && go === 'false')) (document.querySelector('[data-testid=stop-btn]') as HTMLElement).click()
    }, 25)
  }), tapStop)
}

async function playRule(page: Page) {
  await expect(page.getByTestId('rulefind')).toBeVisible()
  const targets = page.locator('[data-target="1"]')
  const n = await targets.count()
  for (let i = 0; i < n; i++) await page.locator('[data-target="1"]').nth(i).click()
  await page.getByRole('button', { name: 'Готово' }).click()
}

async function playBack(page: Page, results: boolean[]) {
  for (const ok of results) {
    const el = page.locator('[data-testid=back][data-answer]')
    await el.waitFor({ timeout: 15_000 })
    const seq = ((await el.getAttribute('data-answer')) as string).split(',').map(Number)
    if (ok) for (const d of seq) await page.locator(`[data-digit="${d}"]`).click()
    else await page.locator(`[data-digit="${(seq[0]! + 1) % 10}"]`).click()
    await expect(el).toHaveCount(0)
  }
}

async function playProbe(page: Page, back = [true, true, false, false]) {
  for (const [i, k] of ['stop', 'rulefind', 'back'].entries()) {
    await expect(page.getByTestId('probe-intro')).toContainText(`Задание ${i + 1} из 3`)
    await page.getByRole('button', { name: 'Начать', exact: true }).click()
    const h = page.getByTestId('howto')
    await page.locator('[data-testid=howto], [data-testid=probe-play]').first().waitFor()
    if (await h.isVisible()) await h.getByRole('button', { name: 'Понятно' }).click()
    await expect(page.getByTestId('probe-play')).toHaveAttribute('data-task', k)
    if (k === 'stop') await playStop(page)
    else if (k === 'rulefind') await playRule(page)
    else await playBack(page, back)
  }
}

test('первая тренировка начинается с контрольного замера; замер из трёх заданий; первая точка', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = watchErrors(page)
  await open(page, D0, '&short=1')
  await expect(page.getByTestId('probe-line')).toContainText('Около 6 минут, чтобы потом было с чем сравнивать')
  await expect(page.getByTestId('train-start')).not.toContainText('Продолжить')
  await page.getByTestId('probe-start').click()
  await playProbe(page)
  await expect(page.getByTestId('probe-summary')).toBeVisible()
  await expect(page.getByTestId('probe-headline')).toContainText('первая точка')
  await expect(page.getByTestId('probe-summary')).toContainText('Контрольный замер: задания, которых нет в тренировках. Это не диагноз и не лечение.')
  const saved = await page.evaluate(() => window.mindloop!.save())
  expect(saved.probes).toHaveLength(1)
  expect(saved.probes[0]?.stop?.acc).toBe(100)
  expect(saved.probes[0]?.back?.span).toBe(4)
  expect(saved.training.done).toEqual([]) // замер не считается тренировкой
  await page.getByRole('button', { name: 'Готово' }).click()
  await expect(page.getByTestId('train-when')).toHaveText('Сегодня день тренировки')
  await expect(page.getByTestId('train-start')).not.toContainText('Продолжить')
  // следующий — не раньше чем через 4 недели
  await expect(page.getByTestId('probe-start')).toHaveCount(0)
  await page.getByTestId('train-start').click()
  await page.getByRole('button', { name: 'Дни и подробности' }).click()
  await expect(page.getByTestId('probe-wait')).toContainText('следующий — с 4 января')
  expect(errors).toEqual([])
})

test('через 4 недели замер снова предлагается; снижение названо снижением; без подстройки', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = watchErrors(page)
  await open(page, '2027-01-03', '&short=1')
  await page.evaluate((h) => window.mindloop!.inject({ probes: [{ date: '2026-12-07', index: 0, ...h }] }), high)
  await expect(page.getByTestId('probe-start')).toHaveCount(0) // 27 дней
  await page.evaluate(() => window.mindloop!.setDate('2027-01-04')) // 28 дней
  await expect(page.getByTestId('probe-line')).toContainText('Пора: прошло 4 недели')
  await page.getByTestId('probe-start').click()
  await playProbe(page)
  await expect(page.getByTestId('probe-headline')).toContainText('ниже')
  await expect(page.getByTestId('probe-headline')).not.toContainText('Пока без изменений')
  await expect(page.getByTestId('probe-lines')).toContainText('ряд короче, чем в прошлый раз')
  const saved = await page.evaluate(() => window.mindloop!.save())
  expect(saved.probes).toHaveLength(2)
  expect(saved.probes[1]?.index).toBe(1)
  await page.getByRole('button', { name: 'Готово' }).click()
  expect(errors).toEqual([])
})

test('замер: условия те же, набор другой (значки «Стоп-сигнала» меняются между замерами)', async ({ page }) => {
  await open(page, '2027-01-04', '&short=1')
  const glyphs = await page.evaluate(async (h) => {
    window.mindloop!.inject({ probes: [{ date: '2026-12-07', index: 0, ...h }] })
    return true
  }, high)
  expect(glyphs).toBe(true)
  await page.getByTestId('probe-start').click()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  await expect(page.getByTestId('howto')).toContainText('Зелёная звезда — жми, красный ромб — нет') // и в примере фигуры этого замера
  await page.getByTestId('howto').getByRole('button', { name: 'Понятно' }).click()
  await expect(page.getByTestId('stop')).toContainText('Зелёная звезда — жми, красный ромб — нет')
  // второй замер (index 1): зелёная звезда вместо зелёного круга
  const stage = page.locator('.stop-stage[data-go="true"] svg')
  await expect(stage).toBeVisible({ timeout: 10_000 })
  await expect(stage).toHaveAttribute('aria-label', 'зелёная звезда')
})

test('«Мой путь»: два разных блока с разными подписями', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, '2027-02-10')
  await page.evaluate((h) => {
    window.mindloop!.loadDemo()
    window.mindloop!.inject({
      probes: [{ date: '2026-12-07', index: 0, stop: { acc: 88, rt: 540, hits: 40, misses: 5, falseAlarms: 5, total: 70 }, rulefind: { acc: 70, secs: 24, hits: 18, falsePicks: 2, missed: 7, targets: 25, boards: 5 }, back: { span: 5, tries: 7 } }, { date: '2027-01-04', index: 1, ...h }],
      training: { levels: { find: 8, shift: 3 }, acc: {}, trials: {}, fitNo: {}, days: [1, 3, 6], done: [], short: [], lastPlan: [], session: null,
        blocks: [{ date: '2027-01-05', task: 'find', level: 4, correct: 8, total: 10 }, { date: '2027-02-08', task: 'find', level: 7, correct: 9, total: 10 }, { date: '2027-02-08', task: 'shift', level: 4, correct: 15, total: 20 }] },
    })
  }, high)
  await page.getByRole('button', { name: 'Мой путь' }).click()
  await page.getByTestId('path-more').click()
  const better = page.getByTestId('path-better')
  const probe = page.getByTestId('path-probe')
  await expect(better.getByRole('heading', { name: 'Мои результаты' })).toBeVisible()
  await expect(probe.getByRole('heading', { name: 'Контрольный замер' })).toBeVisible()
  await expect(better.locator('svg.chart')).toHaveCount(4) // графики вызова дня на месте
  await expect(better.getByTestId('train-levels')).toContainText('Найди на месте')
  await expect(better.getByTestId('train-levels')).toContainText('уровень 4 → 8')
  await expect(probe).toContainText('Контрольный замер: задания, которых нет в тренировках. Это не диагноз и не лечение.')
  await expect(probe).toContainText('без норм и без сравнения с возрастом')
  await expect(probe.getByTestId('path-verdict')).toHaveText('Все показатели выше')
  await expect(probe.locator('.bars li')).toHaveCount(6) // 3 задания × 2 замера
  // замер и тренировка не смешаны: в блоке замера нет уровней, в блоке «лучше в игре» нет замера
  await expect(probe).not.toContainText('уровень')
  await expect(better).not.toContainText('Стоп-сигнал')
  const small = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()) && parseFloat(getComputedStyle(e).fontSize) < 16).length)
  expect(small).toBe(0)
  expect(errors).toEqual([])
})

test('миграция: данные версии 0.2 в браузере открываются, вызов дня цел, после записи схема 7', async ({ page }) => {
  const errors = watchErrors(page)
  const legacy = {
    v: 1, schema: 1, soundOn: true, seenHowTo: { find: true },
    days: { '2026-11-30': { date: '2026-11-30', memorized: true, yesterday: null, tasks: { find: { correct: 5, total: 6 }, blink: { correct: 7, total: 8 }, count: { correct: 4, total: 6 } } } },
    progress: null, training: { levels: {}, blocks: [] }, cards: [], probes: [],
  }
  await page.addInitScript((raw) => { if (!localStorage.getItem('mindloop.v1')) localStorage.setItem('mindloop.v1', raw) }, JSON.stringify(legacy))
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
  await expect(page.getByTestId('train-card')).toBeVisible()
  await page.getByTestId('train-start').click()
  await page.getByRole('button', { name: 'Дни и подробности' }).click()
  await page.getByTestId('days').getByRole('button', { name: 'пт' }).click()
  await page.getByRole('button', { name: 'Назад' }).click()
  const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('mindloop.v1') as string))
  expect(raw.schema).toBe(8)
  expect(raw.days['2026-11-30'].tasks.find).toEqual({ correct: 5, total: 6 })
  expect(raw.seenHowTo).toEqual({ find: true, welcome: true }) // знакомство ему не показываем
  expect(raw.training.days).toEqual([1, 3, 5, 6])
  await page.getByRole('button', { name: 'Мой путь' }).click()
  await page.getByTestId('path-more').click()
  await expect(page.getByTestId('path-better')).toContainText('Найди на месте')
  expect(errors).toEqual([])
})
