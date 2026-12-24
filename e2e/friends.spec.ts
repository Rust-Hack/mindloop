import { expect, test, type Page } from '@playwright/test'
import { checkScreen, open, playDay, watchErrors } from './helpers.ts'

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
  await expect(page.getByTestId('consent')).toContainText('процент верных ответов и цветные отметки за вызов дня')
  await expect(page.getByTestId('consent')).toContainText('Прошлые дни не отправляем')
  expect(await page.evaluate(() => window.mindloop!.net)).toBeUndefined() // до согласия сеть не трогали
  await page.getByRole('button', { name: 'Включить' }).click()
  await expect(page.getByTestId('friends')).toBeVisible()
  const row = page.getByTestId('friend-row')
  await expect(row).toHaveCount(1)
  await expect(row.first()).toContainText('Аня (ты)')
  await expect(row.first()).toContainText('100%')
  await expect(row.first().getByRole('img')).toHaveAccessibleName('Квадраты дня: 🟩🟩🟩')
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
  await expect(page.getByTestId('friends-line')).toContainText('Сравнить вызов дня')
  await page.getByTestId('friends-open').click()
  await expect(page.getByTestId('consent')).toBeVisible()
})

test('пустой список: герой и «Позови друга»; приглашение несёт код, а «Поделиться результатом» — обычную ссылку на игру', async ({ page }) => {
  await open(page, D, NET + '&tgname=Аня')
  await demoDay(page)
  await enableViaCard(page)
  await expect(page.getByTestId('friends-empty')).toBeVisible()
  await expect(page.getByTestId('friends-sum')).toHaveText('Пока в списке только ты')
  await page.getByRole('button', { name: 'Пригласить в друзья' }).click()
  const code = (await page.evaluate(() => window.mindloop!.save())).friends.invite
  expect(code).toMatch(/^[0-9a-f]{10}$/)
  expect(await page.evaluate(() => window.mindloop!.share.last)).toContain(`https://t.me/mindloop_brain_bot?startapp=f${code}`)
  await page.getByRole('button', { name: 'Назад' }).click()
  await page.getByRole('button', { name: 'Поделиться результатом' }).click()
  expect(await page.evaluate(() => window.mindloop!.share.last)).toMatch(/https:\/\/t\.me\/mindloop_brain_bot\?startapp$/)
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
  await expect(b.getByTestId('invite-line')).toContainText('Тебя пригласили в друзья')
  await b.getByRole('button', { name: 'Посмотреть' }).click()
  await expect(b.getByTestId('invite')).toContainText('Капсулы, тренировки, Копилка и итоги теста останутся личными')
  await expect(b.getByTestId('invite')).toContainText('прошлые дни не отправим') // друзья ещё не включены
  await checkScreen(b)
  expect(await b.evaluate(() => window.mindloop!.net)).toBeUndefined() // до «Добавить» сеть не трогали
  await b.getByRole('button', { name: 'Добавить' }).click()
  await expect(b.getByTestId('friends-news')).toHaveText('Новый друг: Аня')
  await expect(b.getByTestId('friend-row')).toHaveCount(2)
  await expect(b.getByTestId('friend-row').nth(0)).toContainText('Боря (ты)')
  await expect(b.getByTestId('friend-row').nth(1)).toContainText('Аня')
  await expect(b.getByTestId('friend-row').nth(0)).toContainText('пока без игры') // Боря сегодня не играл
  await expect(b.getByTestId('friend-row').nth(1)).toContainText('80%') // а результат Ани виден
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
  await expect(rows.nth(4)).toContainText('пока без игры')
  await expect(page.getByTestId('friends-sum')).toHaveText('Сегодня сыграли 3 из 4')
  await expect(rows.first()).toHaveClass(/me/) // моя строка подсвечена
  await page.getByRole('button', { name: 'Назад' }).click()
  await expect(page.getByTestId('friends-line')).toHaveText('Сегодня сыграли 3 из 4')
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
  await expect(page.getByTestId('train-start')).toBeVisible()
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
  await expect(page.getByTestId('delete-confirm')).toContainText('Имя и результаты удалятся с сервера')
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

test('друзья уже включены: приглашение ждёт ответа, «Добавить» — одна связь, после «Убрать» старая ссылка сама не возвращает', async ({ page, context }) => {
  await open(page, D, `${NET}&tgname=Аня`)
  await demoDay(page)
  await enableViaCard(page)
  const code = (await page.evaluate(() => window.mindloop!.save())).friends.invite
  const c = await context.newPage()
  const url = `./?test=1&persist=1&date=${D}${NET}&tgname=Вера`
  await c.goto(url)
  await c.evaluate(() => localStorage.removeItem('mindloop.v1'))
  await c.reload()
  await enableViaCard(c)
  const accepts = () => c.evaluate(() => window.mindloop!.net?.log.filter((x) => x === 'mindloop_accept_invite').length ?? 0)
  const link = async () => { await c.goto('about:blank'); await c.goto(`${url}&tgWebAppStartParam=f${code}`); await expect(c.getByRole('button', { name: 'Играть' })).toBeVisible() }

  await link()
  await expect(c.getByTestId('invite-line')).toBeVisible()
  await c.getByTestId('friends-open').click() // обычный вход в «Друзья» приглашения не принимает
  await expect(c.getByTestId('friend-row')).toHaveCount(1)
  await c.getByRole('button', { name: 'Назад' }).click()
  expect(await accepts()).toBe(0)
  await c.getByRole('button', { name: 'Не сейчас' }).click()
  await expect(c.getByTestId('invite-line')).toHaveCount(0)
  expect((await c.evaluate(() => window.mindloop!.save())).friends).toMatchObject({ on: true, pending: '' })
  await c.reload() // та же страница с той же ссылкой: второй раз не спрашиваем
  await expect(c.getByTestId('friends-line')).toBeVisible()
  await expect(c.getByTestId('invite-line')).toHaveCount(0)

  await link()
  await c.getByRole('button', { name: 'Посмотреть' }).click()
  await expect(c.getByTestId('invite')).not.toContainText('включатся друзья')
  await c.evaluate(() => window.mindloop!.net!.offline(true))
  await c.getByRole('button', { name: 'Добавить' }).click()
  await expect(c.getByRole('alert')).toHaveText('Не удалось добавить друга. Повторить?')
  await c.getByRole('button', { name: 'Закрыть' }).click()
  await c.evaluate(() => window.mindloop!.net!.offline(false))
  await c.getByRole('button', { name: 'Посмотреть' }).click() // закрыли — приглашение ждёт
  await c.getByRole('button', { name: 'Добавить' }).dblclick()
  await expect(c.getByTestId('friend-row')).toHaveCount(2)
  await expect(c.getByTestId('friends-news')).toHaveText('Новый друг: Аня')
  expect((await mockState(c)).friends).toHaveLength(2) // одна дружба, записана в обе стороны

  await c.getByTestId('friends-prune').click()
  await c.getByTestId('friend-drop').click()
  await expect(c.getByTestId('drop-confirm')).not.toContainText('в одном чате') // чатов у Веры нет
  await c.getByTestId('drop-confirm').getByRole('button', { name: 'Убрать' }).click()
  await expect(c.getByTestId('friend-row')).toHaveCount(1)
  await link()
  await expect(c.getByTestId('invite-line')).toBeVisible()
  await c.getByTestId('friends-open').click()
  await expect(c.getByTestId('friend-row')).toHaveCount(1)
  expect(await accepts()).toBe(0)
  expect((await mockState(c)).friends).toHaveLength(0)

  // своя ссылка по себе — не друг
  const mine = (await c.evaluate(() => window.mindloop!.save())).friends.invite
  await c.evaluate(() => { const s = window.mindloop!.save(); window.mindloop!.inject({ friends: { ...s.friends, pending: '' } }); window.mindloop!.setSaved() })
  await c.goto(`${url}&tgWebAppStartParam=f${mine}`)
  await expect(c.getByTestId('friends-line')).toBeVisible()
  await expect(c.getByTestId('invite-line')).toHaveCount(0)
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
  await b.getByRole('button', { name: 'Посмотреть' }).click()
  await b.getByRole('button', { name: 'Добавить' }).click()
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

test('приглашение на новом телефоне: «Пропустить» убирает его, ничего никуда не уходит; ссылка устарела — понятно и можно играть', async ({ page }) => {
  await page.goto(`./?test=1&date=${D}${NET}&tgWebAppStartParam=fabcdef0123`)
  await page.getByRole('button', { name: 'Посмотреть' }).click()
  await page.getByRole('button', { name: 'Пропустить' }).click()
  await expect(page.getByTestId('friends-line')).toContainText('Сравнить вызов дня')
  await expect(page.getByTestId('invite-line')).toHaveCount(0)
  expect((await page.evaluate(() => window.mindloop!.save())).friends).toMatchObject({ on: null, pending: '', device: '' })
  expect(await page.evaluate(() => localStorage.getItem('mindloop.mock'))).toBeNull()

  await page.goto(`./?test=1&date=${D}${NET}&tgWebAppStartParam=fabcdef0124`)
  await page.getByRole('button', { name: 'Посмотреть' }).click()
  await page.getByRole('button', { name: 'Добавить' }).click()
  await expect(page.getByTestId('invite')).toContainText('Приглашение больше не действует')
  await page.getByRole('button', { name: 'К игре' }).click()
  await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible()
  await expect(page.getByTestId('invite-line')).toHaveCount(0)
})

test('друзей много: видно десять, остальные по кнопке; «Убрать?» — окном поверх экрана, список не уезжает', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await open(page, D, NET + '&tgname=Аня')
  await demoDay(page)
  await enableViaCard(page)
  await page.evaluate((day) => {
    const m = JSON.parse(localStorage.getItem('mindloop.mock')!) as { players: Record<string, unknown>; results: Record<string, unknown>; friends: string[][] }
    const me = window.mindloop!.save().friends.device
    for (let i = 0; i < 30; i++) { m.players[`x${i}`] = { secret: 's', name: `Друг ${i}`, invite: `${i}` }; m.results[`x${i}`] = [{ day, squares: 'gyr', share: 40 + i, streak: i }]; m.friends.push([me, `x${i}`], [`x${i}`, me]) }
    localStorage.setItem('mindloop.mock', JSON.stringify(m))
  }, D)
  await page.getByRole('button', { name: 'Назад' }).click()
  await page.getByTestId('friends-open').click()
  const rows = page.getByTestId('friend-row')
  await expect(rows).toHaveCount(10)
  await page.getByTestId('friends-all').click()
  await expect(rows).toHaveCount(31)
  await page.getByTestId('friends-all').click()
  await expect(rows).toHaveCount(10)
  await page.getByTestId('friends-prune').click()
  await expect(rows).toHaveCount(31) // убрать можно любого
  await page.getByTestId('friend-drop').nth(2).click()
  const box = page.getByTestId('drop-confirm')
  await expect(box).toContainText('Друг 27')
  await expect(box.getByRole('button', { name: 'Отмена' })).toBeInViewport()
  await box.getByRole('button', { name: 'Убрать' }).click()
  await expect(box).toHaveCount(0)
  await expect(rows).toHaveCount(10)
  await expect(page.getByTestId('friends-all')).toContainText('30')
})
