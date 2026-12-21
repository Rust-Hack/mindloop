import { expect, test, type Page } from '@playwright/test'
import { open, playDay, watchErrors } from './helpers.ts'

const D = '2026-12-02'
const NET = '&net=mock'
const demoDay = async (page: Page) => { await page.evaluate(() => window.mindloop!.loadDemo(true)) } // сегодня сыграно: 16 из 20 = 80%

async function enableViaCard(page: Page, registered = true) {
  await page.getByTestId('friends-open').click()
  await expect(page.getByTestId('consent')).toBeVisible()
  await page.getByRole('button', { name: 'Включить' }).click()
  await expect(page.getByTestId('friends')).toBeVisible()
  if (registered) await expect.poll(async () => (await page.evaluate(() => window.mindloop!.save())).friends.invite).toMatch(/^[0-9a-f]{10}$/) // регистрация дошла до сервера
}
const mockState = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('mindloop.mock') ?? '{"players":{},"results":{}}') as { players: Record<string, { name: string; invite: string }>; results: Record<string, { day: string; squares: string; share: number }[]>; friends: string[][] })

test('после вызова сразу итог, про друзей не спрашиваем; «Включить» показывает, что уйдёт, и отправляет только сегодняшний день', async ({ page }) => {
  test.setTimeout(90_000)
  const errors = watchErrors(page)
  await open(page, D, NET + '&tgname=Аня')
  await page.evaluate((h) => window.mindloop!.inject({ days: h }), { '2026-12-01': { date: '2026-12-01', memorized: false, yesterday: null, tasks: { find: { correct: 1, total: 6 }, blink: { correct: 1, total: 8 }, count: { correct: 1, total: 6 } } } })
  await playDay(page, D)
  await expect(page.getByTestId('consent')).toHaveCount(0)
  await page.getByTestId('friends-open').click()
  await expect(page.getByTestId('consent')).toContainText('имя, квадраты и процент за вызов дня, серию')
  await expect(page.getByTestId('consent')).toContainText('Прошлые дни не отправляем')
  expect(await page.evaluate(() => window.mindloop!.net)).toBeUndefined() // до согласия сеть не трогали
  await page.getByRole('button', { name: 'Включить' }).click()
  await expect(page.getByTestId('friends')).toBeVisible()
  const row = page.getByTestId('friend-row')
  await expect(row).toHaveCount(1)
  await expect(row.first()).toContainText('Аня (ты)')
  await expect(row.first()).toContainText('🟩🟩🟩')
  await expect(row.first()).toContainText('100%')
  const st = await mockState(page)
  expect(Object.values(st.results)[0]).toEqual([{ day: D, squares: 'ggg', share: 100, streak: 2 }])
  const me = (await page.evaluate(() => window.mindloop!.save())).friends
  expect(me.on).toBe(true)
  expect(me.sent).toContain(D)
  expect(errors).toEqual([])
})

test('«Не сейчас»: ничего не уходит, повторный вход снова спрашивает; игра как раньше', async ({ page }) => {
  await open(page, D, NET)
  await demoDay(page)
  await page.getByTestId('friends-open').click()
  await page.getByRole('button', { name: 'Не сейчас' }).click()
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
  expect((await page.evaluate(() => window.mindloop!.save())).friends).toMatchObject({ on: false, device: '', secret: '' })
  expect(await page.evaluate(() => window.mindloop!.net)).toBeUndefined()
  expect(await page.evaluate(() => localStorage.getItem('mindloop.mock'))).toBeNull()
  await expect(page.getByTestId('friends-line')).toContainText('Позови друга')
  await page.getByTestId('friends-open').click()
  await expect(page.getByTestId('consent')).toBeVisible()
})

test('пустой список: герой и «Позови друга»; ссылка-приглашение несёт код; «Отправить в чат» тоже', async ({ page }) => {
  await open(page, D, NET + '&tgname=Аня')
  await demoDay(page)
  await enableViaCard(page)
  await expect(page.getByTestId('friends-empty')).toBeVisible()
  await expect(page.getByTestId('friends-sum')).toHaveText('Пока ты один в списке')
  await page.getByRole('button', { name: 'Позвать друга' }).click()
  const code = (await page.evaluate(() => window.mindloop!.save())).friends.invite
  expect(code).toMatch(/^[0-9a-f]{10}$/)
  expect(await page.evaluate(() => window.mindloop!.share.last)).toContain(`https://t.me/mindloop_brain_bot?startapp=f${code}`)
  await page.getByRole('button', { name: 'Назад' }).click()
  await page.getByRole('button', { name: 'Отправить в чат' }).click()
  expect(await page.evaluate(() => window.mindloop!.share.last)).toContain(`startapp=f${code}`)
})

test('приглашение по ссылке: второе окно с start_param соглашается, и оба видят друг друга', async ({ page, context }) => {
  const errors = watchErrors(page)
  await open(page, D, NET + '&tgname=Аня')
  await demoDay(page)
  await enableViaCard(page)
  const code = (await page.evaluate(() => window.mindloop!.save())).friends.invite
  const b = await context.newPage()
  const errB = watchErrors(b)
  await b.goto(`./?test=1&date=${D}${NET}&tgname=Боря&tgWebAppStartParam=f${code}`)
  await expect(b.getByRole('button', { name: 'Играть' })).toBeVisible() // приглашение не закрывает игру
  await expect(b.getByTestId('friends-line')).toContainText('Тебя позвали в друзья')
  await b.getByTestId('friends-open').click()
  await expect(b.getByRole('button', { name: 'Играть одному' })).toBeVisible()
  await b.getByRole('button', { name: 'Принять приглашение' }).click()
  await expect(b.getByTestId('friend-row')).toHaveCount(2)
  await expect(b.getByTestId('friend-row').nth(0)).toContainText('Боря (ты)')
  await expect(b.getByTestId('friend-row').nth(1)).toContainText('Аня')
  await expect(b.getByTestId('friend-row').nth(0)).toContainText('ещё не играл') // Боря сегодня не играл
  await expect(b.getByTestId('friend-row').nth(1)).toContainText('80%') // а результат Ани виден
  await expect(b.getByTestId('friends-notice')).toHaveCount(0) // новость — на главном экране
  await b.close()
  // у Ани после «Повторить»/возврата — оба в списке
  await page.getByRole('button', { name: 'Назад' }).click()
  await page.getByTestId('friends-open').click()
  await expect(page.getByTestId('friend-row')).toHaveCount(2)
  await expect(page.getByTestId('friend-row').nth(0)).toContainText('Аня (ты)')
  await expect(page.getByTestId('friend-row').nth(1)).toContainText('Боря')
  expect(errors).toEqual([])
  expect(errB).toEqual([])
})

test('друзья из чата: порядок — ты, сыгравшие по проценту, потом «ещё не играл»; строка «сыграли N из M»', async ({ page }) => {
  await open(page, D, `${NET}&friends=4&chat=seed&tgname=Аня`)
  await demoDay(page)
  await page.getByTestId('friends-open').click()
  await expect(page.getByTestId('chat-check')).not.toBeChecked() // по умолчанию чат меня не видит
  await page.getByTestId('chat-check').check()
  await page.getByRole('button', { name: 'Включить' }).click()
  const rows = page.getByTestId('friend-row')
  await expect(rows).toHaveCount(5)
  const names = await rows.locator('.fname').allTextContents()
  expect(names).toEqual(['Аня (ты)', 'Боря', 'Дима', 'Оля', 'Вера'])
  await expect(rows.nth(1)).toContainText('100%')
  await expect(rows.nth(4)).toContainText('ещё не играл')
  await expect(page.getByTestId('friends-sum')).toHaveText('Друзья сегодня: 4 из 5 сыграли')
  await expect(rows.first()).toHaveClass(/me/) // моя строка подсвечена
  await page.getByRole('button', { name: 'Назад' }).click()
  await expect(page.getByTestId('friends-line')).toHaveText('Друзья сегодня: 4 из 5 сыграли')
})

test('нет связи: друзья пишут «нет связи», игра работает; связь вернулась — «Повторить», результат уходит', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, D, `${NET}&offline=1&tgname=Аня`)
  await demoDay(page)
  await enableViaCard(page, false)
  await expect(page.getByTestId('friends-offline')).toContainText('Нет связи')
  expect((await page.evaluate(() => window.mindloop!.save())).friends.sent).toEqual([]) // результат ждёт
  await page.getByRole('button', { name: 'Назад' }).click()
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible() // главный экран живой
  await expect(page.getByRole('button', { name: 'Начать тренировку' })).toBeVisible()
  await page.evaluate(() => window.mindloop!.net!.offline(false))
  await page.getByTestId('friends-open').click()
  await expect(page.getByTestId('friend-row')).toHaveCount(1)
  await expect(page.getByTestId('friend-row').first()).toContainText('80%')
  expect((await page.evaluate(() => window.mindloop!.save())).friends.sent).toContain(D)
  // снова пропала связь: «Повторить» не падает
  await page.evaluate(() => window.mindloop!.net!.offline(true))
  await page.getByRole('button', { name: 'Назад' }).click()
  await page.getByTestId('friends-open').click()
  await expect(page.getByTestId('friends-offline')).toBeVisible()
  await page.evaluate(() => window.mindloop!.net!.offline(false))
  await page.getByRole('button', { name: 'Повторить' }).click()
  await expect(page.getByTestId('friend-row')).toHaveCount(1)
  expect(errors.filter((e) => !/Failed to load resource|ERR_/.test(e))).toEqual([])
})

test('имя: меняется нажатием, не больше 24 знаков', async ({ page }) => {
  await open(page, D, `${NET}&tgname=Аня`)
  await demoDay(page)
  await enableViaCard(page)
  await page.getByTestId('name-edit').click()
  const input = page.getByTestId('name-input')
  await expect(input).toHaveValue('Аня')
  expect(await input.evaluate((e: HTMLInputElement) => e.maxLength)).toBe(24)
  await input.fill('Очень-очень-длинное-имя-игрока-1234567890')
  await page.getByRole('button', { name: 'Сохранить' }).click()
  const name = (await page.evaluate(() => window.mindloop!.save())).friends.name
  expect(name.length).toBeLessThanOrEqual(24)
  await expect(page.getByTestId('friend-row').first()).toContainText(name)
  const st = await mockState(page)
  expect(Object.values(st.players)[0]!.name).toBe(name)
})

test('удалить себя: после подтверждения имя, результаты и связи исчезают с сервера; без связи удалить нельзя и личность остаётся', async ({ page }) => {
  await open(page, D, `${NET}&tgname=Аня`)
  await demoDay(page)
  await enableViaCard(page)
  await expect(page.getByTestId('friend-row')).toHaveCount(1)
  await page.getByTestId('delete-me').click()
  await expect(page.getByTestId('delete-confirm')).toContainText('Удалить имя и результаты')
  await page.evaluate(() => window.mindloop!.net!.offline(true))
  await page.getByTestId('delete-confirm').getByRole('button', { name: 'Удалить' }).click()
  await expect(page.getByText('Нет связи: удалить не получилось')).toBeVisible()
  expect((await page.evaluate(() => window.mindloop!.save())).friends.on).toBe(true)
  await page.evaluate(() => window.mindloop!.net!.offline(false))
  await page.getByTestId('delete-me').click()
  await page.getByTestId('delete-confirm').getByRole('button', { name: 'Удалить' }).click()
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
  const st = await mockState(page)
  expect(Object.keys(st.players)).toHaveLength(0)
  expect(Object.keys(st.results)).toHaveLength(0)
  expect((await page.evaluate(() => window.mindloop!.save())).friends).toMatchObject({ on: false, device: '', secret: '', invite: '' })
  expect((await page.evaluate(() => window.mindloop!.save())).days[D]).toBeDefined() // сама игра не тронута
})

test('личность хранится: после перезагрузки тот же игрок, повторно не регистрируется', async ({ page }) => {
  await page.goto(`./?test=1&persist=1&date=${D}${NET}&tgname=Аня`)
  await page.evaluate(() => { localStorage.removeItem('mindloop.v1') })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
  await demoDay(page)
  await page.evaluate(() => window.mindloop!.inject({}))
  await enableViaCard(page)
  const first = (await page.evaluate(() => window.mindloop!.save())).friends
  expect(first.device).toMatch(/^[0-9a-f-]{36}$/)
  expect(first.secret.length).toBeGreaterThanOrEqual(32)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
  const again = (await page.evaluate(() => window.mindloop!.save())).friends
  expect(again.device).toBe(first.device)
  expect(again.invite).toBe(first.invite)
  expect(again.on).toBe(true)
})

test('у тех, кто уже включил друзей, приглашение принимается сразу, без вопросов; на главном экране — новость', async ({ page, context }) => {
  await open(page, D, `${NET}&tgname=Аня`)
  await demoDay(page)
  await enableViaCard(page)
  const code = (await page.evaluate(() => window.mindloop!.save())).friends.invite
  const c = await context.newPage()
  await c.goto(`./?test=1&persist=1&date=${D}${NET}&tgname=Вера`)
  await c.evaluate(() => localStorage.removeItem('mindloop.v1'))
  await c.reload()
  await expect(c.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
  await enableViaCard(c)
  await c.goto(`./?test=1&persist=1&date=${D}${NET}&tgname=Вера&tgWebAppStartParam=f${code}`)
  await expect(c.getByRole('heading', { name: 'Mindloop' })).toBeVisible() // без экрана согласия
  await expect(c.getByTestId('friends-notice')).toHaveText('Новый друг: Аня')
  expect((await mockState(c)).friends).toHaveLength(2) // дружба двусторонняя
  await c.getByTestId('friends-open').click()
  await expect(c.getByTestId('friend-row')).toHaveCount(2)
  // своя ссылка по себе — не друг
  const mine = (await c.evaluate(() => window.mindloop!.save())).friends.invite
  await c.goto(`./?test=1&persist=1&date=${D}${NET}&tgWebAppStartParam=f${mine}`)
  await expect(c.getByRole('heading', { name: 'Mindloop' })).toBeVisible()
  expect((await c.evaluate(() => window.mindloop!.save())).friends.pending).toBe('')
})

test('чат: без отдельного «да» меня в нём не видят; включил и вышел — снова не видят; друзья остаются', async ({ page }) => {
  await open(page, D, `${NET}&friends=2&chat=seed&tgname=Аня`)
  await demoDay(page)
  await enableViaCard(page)
  await expect(page.getByTestId('friend-row')).toHaveCount(1) // друзей включил, а чат — нет
  await expect(page.getByTestId('friends-chat')).toContainText('Здесь тебя пока не видят')
  await page.getByTestId('chat-join').click()
  await expect(page.getByTestId('friend-row')).toHaveCount(3)
  expect((await page.evaluate(() => window.mindloop!.save())).friends.chats).toEqual(['seed'])
  await page.evaluate(() => window.mindloop!.net!.offline(true)) // без связи выйти нельзя, и это честно сказано
  await page.getByTestId('chat-leave').click()
  await expect(page.getByText('Нет связи: не получилось')).toBeVisible()
  await page.evaluate(() => window.mindloop!.net!.offline(false))
  await page.getByTestId('chat-leave').click()
  await expect(page.getByTestId('friend-row')).toHaveCount(1)
  expect((await page.evaluate(() => window.mindloop!.save())).friends.chats).toEqual([])
})

test('убрать одного друга: после подтверждения оба пропадают друг у друга', async ({ page, context }) => {
  await open(page, D, NET + '&tgname=Аня')
  await demoDay(page)
  await enableViaCard(page)
  const code = (await page.evaluate(() => window.mindloop!.save())).friends.invite
  const b = await context.newPage()
  await b.goto(`./?test=1&date=${D}${NET}&tgname=Боря&tgWebAppStartParam=f${code}`)
  await b.getByTestId('friends-open').click()
  await b.getByRole('button', { name: 'Принять приглашение' }).click()
  await expect(b.getByTestId('friend-row')).toHaveCount(2)
  await b.getByTestId('friends-prune').click()
  await b.getByTestId('friend-drop').click()
  await b.getByTestId('drop-confirm').getByRole('button', { name: 'Отмена' }).click()
  await expect(b.getByTestId('friend-row')).toHaveCount(2)
  await b.getByTestId('friend-drop').click()
  await b.getByTestId('drop-confirm').getByRole('button', { name: 'Убрать' }).click()
  await expect(b.getByTestId('friend-row')).toHaveCount(1)
  expect((await mockState(b)).friends).toHaveLength(0)
  expect(Object.keys((await mockState(b)).players)).toHaveLength(2) // сами игроки на месте
})

test('приглашение: «Играть одному» убирает его, результат никуда не уходит', async ({ page }) => {
  await page.goto(`./?test=1&date=${D}${NET}&tgWebAppStartParam=fabcdef0123`)
  await page.getByTestId('friends-open').click()
  await page.getByRole('button', { name: 'Играть одному' }).click()
  await expect(page.getByTestId('friends-line')).toContainText('Позови друга')
  expect((await page.evaluate(() => window.mindloop!.save())).friends).toMatchObject({ on: false, pending: '' })
  expect(await page.evaluate(() => localStorage.getItem('mindloop.mock'))).toBeNull()
})
