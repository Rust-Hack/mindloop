import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { CONFIG } from '../src/config.ts'
import { streakText, ABOUT, APP, BUTTONS, INVITE, ITEMS, PHOTO, SHARE, TEXTS, forget, handle, statsText, webhookSecret } from '../supabase/functions/mindloop-bot/index.ts'

const env = { token: '1:test', supabaseUrl: 'https://x.supabase.co', dbKey: 'service' }
const URL_ = 'https://x.supabase.co/functions/v1/mindloop-bot'
interface Call { method: string; body: Record<string, unknown> }
/** Поддельный Telegram: запоминает вызовы, `bad` — какие методы и с каким кодом отказать. */
function fake(bad: Record<string, number> = {}, username = 'mindloop_brain_bot', base: Record<string, unknown> = { mindloop_remind_off: 'off', mindloop_remind_set: 'on' }) {
  base = { mindloop_notes_take: [], mindloop_pay_stats: null, mindloop_is_owner: false, ...base }
  const calls: Call[] = []
  const db: Call[] = []
  const f = async (url: string, init: RequestInit): Promise<Response> => {
    const method = url.split('/').pop() as string
    if (method in base) { db.push({ method, body: JSON.parse(init.body as string) as Record<string, unknown> }); return new Response(JSON.stringify(base[method]), { status: bad[method] ?? 200 }) }
    calls.push({ method, body: JSON.parse(init.body as string) as Record<string, unknown> })
    if (bad[method] === 0) throw new Error('нет сети')
    const code = bad[method] ?? 200
    return new Response(JSON.stringify({ ok: code === 200, result: method === 'getMe' ? { username } : method === 'createInvoiceLink' ? 'https://t.me/$abc' : {} }), { status: code })
  }
  return { calls, db, f }
}
let id = 0
const msg = (text: string | undefined, chat: Record<string, unknown> = { id: 7, type: 'private' }) => ({ update_id: ++id, message: { text, chat, from: { id: 7 } } })
const post = async (body: unknown, f: (u: string, i: RequestInit) => Promise<Response>, now = 1_000_000, secret?: string) =>
  handle(new Request(URL_, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'x-telegram-bot-api-secret-token': secret ?? (await webhookSecret(env.token)) } }), env, f, now)

beforeEach(forget)

describe('бот отвечает', () => {
  it('/start — картинка, текст и три кнопки: игра, «Копилка», позвать друга', async () => {
    const t = fake()
    expect((await post(msg('/start'), t.f)).status).toBe(200)
    expect(t.calls).toHaveLength(1)
    expect(t.calls[0]).toMatchObject({ method: 'sendPhoto', body: { chat_id: 7, photo: PHOTO, caption: TEXTS.start } })
    expect(t.calls[0]?.body.reply_markup).toEqual({ inline_keyboard: [[{ text: 'Играть', url: CONFIG.tgAppLink }], [{ text: 'Копилка · слова и столицы', url: `${CONFIG.tgAppLink}=learn` }], [{ text: 'Позвать друга', url: SHARE }]] })
    expect(APP).toBe(CONFIG.tgAppLink)
  })
  it('/start с параметром и с именем бота — то же самое', async () => {
    const t = fake()
    await post(msg('/start learn'), t.f); await post(msg('/START@mindloop_brain_bot'), t.f)
    expect(t.calls.map((c) => c.method)).toEqual(['sendPhoto', 'sendPhoto'])
  })
  it('/start с меткой источника: «Играть» передаёт её игре; приглашение и «learn» — не метки', async () => {
    const urls = async (text: string) => { const t = fake(); await post(msg(text), t.f); return (t.calls[0]?.body as { reply_markup: { inline_keyboard: { url: string }[][] } }).reply_markup.inline_keyboard.map((r) => r[0]?.url) }
    expect((await urls('/start Karaklik'))[0]).toBe(`${APP}=karaklik`)
    expect((await urls('/start Karaklik'))[1]).toBe(`${APP}=learn`)
    for (const x of ['/start', '/start learn', '/start fabcdef0123', '/start <b>', '/start a b']) expect((await urls(x))[0]).toBe(APP)
  })
  describe('Сводка с пробами команды', () => {
    const trial = 'bot_mindloop_test'
    const rows = (source: string, values: Record<string, number>, day = '2026-12-29') =>
      Object.entries(values).map(([event, n]) => ({ source, day, event, n }))
    const events = { open: 2, new: 2, start: 1, done: 1 }
    it('вход прежнего игрока остаётся, пробы исключены из итогов, дней и источников', () => {
      const [people, team] = statsText([...rows('bot_mindloop_ig', events), ...rows(trial, events), ...rows('old', { open: 1 })]).split('Пробы команды')
      for (const s of ['Новых телефонов: 2', 'Начали первый вызов: 1', 'Прошли его: 1', '29.12: 3 / 2', 'bot_mindloop_ig: 2 / 1 / 0']) expect(people).toContain(s)
      expect(people).not.toContain(trial)
      expect(team).toContain('bot_mindloop_test: 2 / 1 / 0')
      expect(team).toContain('Входов за все дни: 2 · начали: 1')
    })
    it('только пробы и полностью пустой ответ различаются', () => {
      const report = statsText(rows(trial, events))
      expect(report).toContain('Новых телефонов: 0')
      expect(report).not.toMatch(/Откуда|По дням|29\.12/)
      expect(report).toContain('bot_mindloop_test: 2 / 1 / 0')
      expect(statsText([])).toBe('За неделю пока ничего не посчитано.')
    })
    it('возврат пробы без нового телефона не теряется', () => {
      const [people, team] = statsText([...rows('direct', { open: 1, new: 1 }), ...rows(trial, { open: 3, next: 1, week: 2 }, '2026-12-28')]).split('Пробы команды')
      expect(people).not.toContain('28.12')
      expect(people).toContain('Вернулись на следующий день: 0\nВернулись через неделю: 0')
      expect(team).toContain('bot_mindloop_test: 0 / 0 / 1')
      expect(team).toContain('Входов за все дни: 3 · начали: 0 · вернулись через неделю: 2')
    })
    it('только точная метка Воро отделяет пробы', () => {
      const text = statsText(['bot_mindloop_test2', 'direct'].flatMap(s => rows(s, { open: 1, new: 1 })))
      expect(text).toContain('Новых телефонов: 2')
      expect(text).toContain('bot_mindloop_test2: 1 / 0 / 0')
      expect(text).toContain('direct: 1 / 0 / 0')
      expect(text).not.toContain('Пробы команды')
    })
  })
  it('/stats — числа только автору, остальным обычная подсказка', async () => {
    const rows = [{ day: '2026-12-29', event: 'new', source: 'karaklik', n: 40 }, { day: '2026-12-29', event: 'new', source: 'direct', n: 2 }, { day: '2026-12-29', event: 'open', source: 'karaklik', n: 45 }, { day: '2026-12-29', event: 'done', source: 'karaklik', n: 21 }]
    const a = fake({}, undefined, { mindloop_counts_read: rows, mindloop_is_owner: true })
    await post(msg('/stats'), a.f)
    const text = a.calls[0]?.body.text as string
    for (const s of ['Новых телефонов: 42', 'Прошли его: 21', '29.12: 45 / 42', 'karaklik: 40 / 21 / 0']) expect(text).toContain(s)
    const b = fake({}, undefined, { mindloop_counts_read: [], mindloop_is_owner: false })
    await post(msg('/stats'), b.f)
    expect(b.calls[0]?.body.text).toBe(TEXTS.other)
  })
  it('картинка не открылась — приходит тот же текст с теми же кнопками; заблокирован, просят подождать, нет ответа — молчим', async () => {
    for (const code of [400, 500]) {
      const a = fake({ sendPhoto: code })
      await post(msg('/start'), a.f)
      expect(a.calls.map((c) => c.method)).toEqual(['sendPhoto', 'sendMessage'])
      expect(a.calls[1]?.body).toMatchObject({ text: TEXTS.start, reply_markup: a.calls[0]?.body.reply_markup })
    }
    for (const code of [403, 429, 0]) {
      const b = fake({ sendPhoto: code })
      expect((await post(msg('/start'), b.f)).status).toBe(200)
      expect(b.calls).toHaveLength(1)
    }
  })
  it('/help, /invite, /privacy, /stop — свой текст каждый раз', async () => {
    const t = fake()
    for (const c of ['help', 'help', 'invite', 'privacy', 'stop'] as const) await post(msg(`/${c}`), t.f)
    expect(t.calls.map((c) => c.body.text)).toEqual([TEXTS.help, TEXTS.help, TEXTS.invite, TEXTS.privacy, TEXTS.stop])
    expect(t.calls.map((c) => 'reply_markup' in c.body)).toEqual([true, true, true, false, false])
  })
  it('приглашение: обычное окно «поделиться» с прямой ссылкой на игру', () => {
    const u = new URL(SHARE)
    expect(u.origin + u.pathname).toBe('https://t.me/share/url')
    expect(u.searchParams.get('url')).toBe(CONFIG.tgAppLink)
    expect(u.searchParams.get('text')).toBe(INVITE)
  })
  it('случайный текст — подсказка с одной кнопкой не чаще раза в минуту; фото и стикеры пропускаем', async () => {
    const t = fake()
    await post(msg(undefined), t.f, 1_000_000); expect(t.calls).toHaveLength(0)
    await post(msg('привет'), t.f, 1_001_000); await post(msg('ещё'), t.f, 1_030_000); await post(msg('/unknown'), t.f, 1_062_000)
    expect(t.calls.map((c) => c.body.text)).toEqual([TEXTS.other, TEXTS.other])
    expect(t.calls[0]?.body.reply_markup).toEqual({ inline_keyboard: [[{ text: 'Играть', url: CONFIG.tgAppLink }]] })
  })
})

describe('бот молчит, когда надо', () => {
  it('повторная доставка — один ответ; группа, канал и мусор — ни одного', async () => {
    const t = fake()
    const one = msg('/start')
    await post(one, t.f); await post(one, t.f)
    expect(t.calls).toHaveLength(1)
    for (const x of [msg('/start', { id: -5, type: 'group' }), { update_id: 9e6 }, 'не json', 'null']) expect((await post(x, t.f)).status).toBe(200)
    expect(t.calls).toHaveLength(1)
  })
  it('чужой запрос без секрета — отказ, Telegram не зовём', async () => {
    const t = fake()
    expect((await post(msg('/start'), t.f, 1, 'wrong')).status).toBe(401)
    expect(t.calls).toHaveLength(0)
  })
  it('Telegram не отвечает — всё равно 200', async () => {
    expect((await post(msg('/start'), fake({ sendPhoto: 0 }).f)).status).toBe(200)
  })
})

describe('включение', () => {
  const setup = (f: (u: string, i: RequestInit) => Promise<Response>, e = env, now = 1_000_000) => handle(new Request(`${URL_}?setup=1`), e, f, now).then((r) => r.json())
  it('ставит вебхук только на свой адрес, команды, кнопку «Играть» и описания; токен и секрет в ответ не попадают', async () => {
    const t = fake()
    const r = await setup(t.f)
    expect(r).toEqual({ status: 'ok', commands: true, menu: true, description: true, short: true })
    expect(t.calls.map((c) => c.method)).toEqual(['getMe', 'setWebhook', 'setMyCommands', 'setChatMenuButton', 'setMyDescription', 'setMyShortDescription'])
    expect(t.calls[3]?.body).toEqual({ menu_button: { type: 'web_app', text: 'Играть', web_app: { url: CONFIG.link } } })
    expect(t.calls[1]?.body).toMatchObject({ url: URL_, allowed_updates: ['message', 'pre_checkout_query'], secret_token: await webhookSecret(env.token) })
    expect(await setup(t.f, env, 1_001_000)).toEqual({ status: 'wait' })
  })
  it('Telegram отказал в одном тексте — остальное включено, и видно, что не вышло', async () => {
    expect(await setup(fake({ setMyDescription: 429 }).f)).toEqual({ status: 'ok', commands: true, menu: true, description: false, short: true })
  })
  it('в секретах токен другого бота — ничего не трогаем', async () => {
    const t = fake({}, 'other_bot')
    expect(await setup(t.f)).toEqual({ status: 'wrong_bot' })
    expect(t.calls.map((c) => c.method)).toEqual(['getMe'])
  })
  it('токена нет — «not_configured»', async () => {
    expect(await setup(fake().f, { ...env, token: '' })).toEqual({ status: 'not_configured' })
  })
})

it('тексты: влезают в Telegram, теги закрыты, картинка /start лежит на сайте и меньше 5 МБ', () => {
  expect(TEXTS.start.length).toBeLessThanOrEqual(1024)
  expect(ABOUT.description.length).toBeLessThanOrEqual(512)
  expect(ABOUT.short.length).toBeLessThanOrEqual(120)
  for (const b of Object.values(BUTTONS).flat()) expect(b.url).toMatch(/^https:\/\/t\.me\//)
  for (const t of Object.values(TEXTS)) { expect(t.length).toBeLessThan(4096); expect(t.replace(/<b>[^<]*<\/b>/g, '')).not.toMatch(/[<>&]/) }
  const name = PHOTO.replace('https://rust-hack.github.io/mindloop/', '').replace(/\?.*/, '')
  expect(readFileSync(`public/${name}`).length).toBeLessThan(5_000_000)
})

describe('сообщения о проблемах — автору', () => {
  const notes = (f: (u: string, i: RequestInit) => Promise<Response>) => handle(new Request(`${URL_}?notes=1`, { method: 'POST' }), env, f)
  const two = [{ tg_id: 5, id: 1, version: '1.8.2', platform: 'ios', body: 'Не понял <b>правило</b>' }, { tg_id: 5, id: 2, version: '1.8.2', platform: 'zzz', body: 'второе' }]
  it('пересылает текст как есть, с телефоном и версией; наружу ничего не говорит', async () => {
    const t = fake({}, undefined, { mindloop_notes_take: two, mindloop_notes_back: 'ok' })
    expect(await (await notes(t.f)).json()).toEqual({ status: 'ok' })
    expect(t.calls.map((c) => [c.method, c.body.chat_id, c.body.text])).toEqual([['sendMessage', 5, 'Сообщение о проблеме в Mindloop\n\nНе понял <b>правило</b>\n\nайфон, версия 1.8.2'], ['sendMessage', 5, 'Сообщение о проблеме в Mindloop\n\nвторое\n\nдругое устройство, версия 1.8.2']])
    expect(t.calls[0]?.body.parse_mode).toBeUndefined()
    expect(t.db).toHaveLength(1)
  })
  it('Telegram не принял — сообщения возвращаются в очередь; базы нет — тихо', async () => {
    const t = fake({ sendMessage: 429 }, undefined, { mindloop_notes_take: two, mindloop_notes_back: 'ok' })
    await notes(t.f)
    expect(t.calls).toHaveLength(1)
    expect(t.db[1]).toEqual({ method: 'mindloop_notes_back', body: { p_ids: [1, 2] } })
    const none = fake({ mindloop_notes_take: 500 }, undefined, { mindloop_notes_take: 'x' })
    expect((await notes(none.f)).status).toBe(200)
    expect(none.calls).toEqual([])
  })
})

describe('напоминания', () => {
  const NOW = Date.UTC(2026, 11, 23, 16)
  const hmac = async (key: string | Uint8Array<ArrayBuffer>, text: string) => {
    const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? new TextEncoder().encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text)))
  }
  const signed = async (token = env.token, at = NOW) => {
    const q = new URLSearchParams({ user: JSON.stringify({ id: 42, first_name: 'Аня & К' }), auth_date: String(at / 1000), signature: 'x' })
    const check = [...q].map(([k, v]) => `${k}=${v}`).sort().join('\n')
    q.set('hash', [...(await hmac(await hmac('WebAppData', token), check))].map((b) => b.toString(16).padStart(2, '0')).join(''))
    return q.toString()
  }
  const game = async (body: object, f: (u: string, i: RequestInit) => Promise<Response>) => {
    const r = await handle(new Request(`${URL_}?game=1`, { method: 'POST', body: JSON.stringify(body) }), env, f, NOW)
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(new URL(CONFIG.link).origin)
    return ((await r.json()) as { status: string }).status
  }
  it('игра включает, обновляет и выключает; номер берём только из подписи Telegram', async () => {
    const t = fake()
    const initData = await signed()
    expect(await game({ initData, act: 'on', played: '2026-12-23', streak: 4, capsule: '2026-12-23', p_tg: 1 }, t.f)).toBe('on')
    expect(await game({ initData, act: 'state', played: 'чушь', streak: 1.5, capsule: null }, t.f)).toBe('on')
    expect(await game({ initData, act: 'off' }, t.f)).toBe('off')
    expect(t.db.map((c) => c.body)).toEqual([
      { p_tg: 42, p_turn_on: true, p_played: '2026-12-23', p_streak: 4, p_capsule: '2026-12-23' },
      { p_tg: 42, p_turn_on: false, p_played: null, p_streak: 0, p_capsule: null }, { p_tg: 42 },
    ])
    expect(t.calls).toEqual([])
  })
  it('подделка, старая подпись, мусор — отказ, базу не трогаем; база молчит — fail', async () => {
    const t = fake()
    const good = await signed()
    for (const initData of [await signed('2:other'), await signed(env.token, NOW - 49 * 3_600_000), good.replace('42', '43'), '', undefined]) expect(await game({ initData, act: 'on' }, t.f)).toBe('denied')
    expect(await handle(new Request(`${URL_}?game=1`, { method: 'POST', body: 'мусор' }), env, t.f, NOW).then((r) => r.json())).toEqual({ status: 'denied' })
    expect(t.db).toEqual([])
    expect(await game({ initData: good, act: 'on' }, fake({ mindloop_remind_set: 500 }).f)).toBe('fail')
  })
  const tick = (f: (u: string, i: RequestInit) => Promise<Response>, waits: number[] = []) =>
    handle(new Request(`${URL_}?tick=1`, { method: 'POST', body: '{}' }), env, f, NOW, async (ms) => { waits.push(ms) }).then((r) => r.json())
  it('расписание: пишет тем, кого назвала база; закрыл бота — выключаем', async () => {
    const t = fake({}, undefined, { mindloop_remind_due: [{ tg_id: 1, what: 'capsule', streak: 0 }, { tg_id: 2, what: 'streak', streak: 21 }], mindloop_remind_off: 'off' })
    expect(await tick(t.f)).toEqual({ status: 'ok', sent: 2 })
    expect(t.calls.map((c) => [c.body.chat_id, c.body.text])).toEqual([[1, TEXTS.capsule], [2, streakText(21)]])
    const b = fake({ sendMessage: 403 }, undefined, { mindloop_remind_due: [{ tg_id: 1, what: 'capsule', streak: 0 }], mindloop_remind_off: 'off' })
    expect(await tick(b.f)).toEqual({ status: 'ok', sent: 0 })
    expect(b.db.at(-1)).toEqual({ method: 'mindloop_remind_off', body: { p_tg: 1 } })
  })
  it('много людей — по 25 в секунду; Telegram просит подождать — останавливаемся; базы нет — тихо', async () => {
    const mindloop_remind_due = Array.from({ length: 60 }, (_, i) => ({ tg_id: i + 1, what: 'capsule', streak: 0 }))
    const waits: number[] = []
    expect(await tick(fake({}, undefined, { mindloop_remind_due }).f, waits)).toEqual({ status: 'ok', sent: 60 })
    expect(waits).toEqual([1000, 1000])
    const slow = fake({ sendMessage: 429 }, undefined, { mindloop_remind_due })
    await tick(slow.f)
    expect(slow.calls).toHaveLength(25)
    expect(await tick(fake({ mindloop_remind_due: 500 }, undefined, { mindloop_remind_due: 'x' }).f)).toEqual({ status: 'ok', sent: 0 })
  })
  it('/stop: выключили — говорим; база молчит — просим повторить', async () => {
    const t = fake({ mindloop_remind_off: 500 })
    await post(msg('/stop'), t.f)
    expect(t.calls[0]?.body.text).toBe(TEXTS.stopFail)
  })
  it('склонение дней', () => {
    expect([1, 2, 5, 11, 21, 22, 112].map((n) => streakText(n).split('.')[0])).toEqual(['Серия — 1 день', 'Серия — 2 дня', 'Серия — 5 дней', 'Серия — 11 дней', 'Серия — 21 день', 'Серия — 22 дня', 'Серия — 112 дней'])
  })

  // ---------- «Плюс» за звёзды ----------
  const shop = async (body: object, f: (u: string, i: RequestInit) => Promise<Response>) => (await handle(new Request(`${URL_}?shop=1`, { method: 'POST', body: JSON.stringify(body) }), env, f, NOW)).json() as Promise<unknown>
  const pay = (x: object = {}) => ({ currency: 'XTR', total_amount: 500, invoice_payload: 'mindloop:forever', telegram_payment_charge_id: 'ch1', ...x })
  const paid = (kind: string, x: object = {}) => ({ update_id: ++id, message: { chat: { id: 7, type: 'private' }, from: { id: 7 }, [kind]: pay(x) } })
  it('магазин: состояние и счёт только по подписи; цену ставит база, а не игра', async () => {
    const initData = await signed()
    const s = { on: true, month: 100, forever: 500, thanks: 50, mine: false, until: null }
    const t = fake({}, undefined, { mindloop_shop_state: s, mindloop_pay_check: { status: 'ok', stars: 500 } })
    expect(await shop({ initData, act: 'state' }, t.f)).toEqual({ status: 'ok', shop: s })
    expect(await shop({ initData, act: 'invoice', item: 'forever', stars: 1 }, t.f)).toEqual({ status: 'ok', link: 'https://t.me/$abc' })
    expect(t.db.at(-1)?.body).toEqual({ p_tg: 42, p_item: 'forever' })
    expect(t.calls).toEqual([{ method: 'createInvoiceLink', body: { title: ITEMS.forever.title, description: ITEMS.forever.about, payload: 'mindloop:forever', currency: 'XTR', prices: [{ label: ITEMS.forever.title, amount: 500 }] } }])
    for (const x of ['on', 'toString', '', null]) expect(await shop({ initData, act: 'invoice', item: x }, t.f)).toEqual({ status: 'bad_item' })
    expect(await shop({ initData: 'user=1', act: 'invoice', item: 'forever' }, t.f)).toEqual({ status: 'denied' })
    const off = fake({}, undefined, { mindloop_pay_check: { status: 'off' } })
    expect(await shop({ initData, act: 'invoice', item: 'month' }, off.f)).toEqual({ status: 'off' })
    expect(off.calls).toEqual([])
    expect(await shop({ initData, act: 'state' }, fake({ mindloop_shop_state: 500 }, undefined, { mindloop_shop_state: s }).f)).toEqual({ status: 'fail' })
    // Telegram не примет длиннее: название 32 знака, описание 255
    for (const i of Object.values(ITEMS)) { expect(i.title.length).toBeLessThanOrEqual(32); expect(i.about.length).toBeLessThanOrEqual(255) }
  })
  it('перед списанием сверяем с базой; не сошлось или база молчит — отказываем, звёзды остаются у игрока', async () => {
    const q = (x: object = {}) => ({ update_id: ++id, pre_checkout_query: { id: 'q1', from: { id: 7 }, ...pay(x) } })
    const answer = async (b: object, base: unknown, bad = {}) => { const t = fake(bad, undefined, { mindloop_pay_check: base }); await post(b, t.f); return { ...t.calls[0]?.body, asked: t.db[0]?.body } }
    expect(await answer(q(), { status: 'ok', stars: 500 })).toEqual({ pre_checkout_query_id: 'q1', ok: true, asked: { p_tg: 7, p_item: 'forever', p_stars: 500 } })
    for (const [b, base, bad] of [[q(), { status: 'bad_price' }], [q(), { status: 'owned' }], [q(), { status: 'off' }], [q({ currency: 'USD' }), { status: 'ok' }], [q({ invoice_payload: 'чужое' }), { status: 'ok' }], [q(), { status: 'ok' }, { mindloop_pay_check: 500 }]] as const) {
      const a = await answer(b, base, bad) as unknown as { ok: boolean; error_message: string }
      expect(a.ok).toBe(false)
      expect(a.error_message).toBeTruthy()
    }
  })
  it('оплата: выдаём по базе и благодарим один раз; база молчит — 500, чтобы Telegram прислал ещё раз', async () => {
    const t = fake({}, undefined, { mindloop_pay_done: 'ok' })
    expect((await post(paid('successful_payment'), t.f)).status).toBe(200)
    expect(t.db[0]?.body).toEqual({ p_charge: 'ch1', p_tg: 7, p_item: 'forever', p_stars: 500 })
    expect(t.calls[0]?.body.text).toBe(TEXTS.bought)
    const again = fake({}, undefined, { mindloop_pay_done: 'repeat' })
    expect((await post(paid('successful_payment'), again.f)).status).toBe(200)
    expect(again.calls).toEqual([])
    const same = paid('successful_payment')
    expect((await post(same, fake({ mindloop_pay_done: 500 }, undefined, { mindloop_pay_done: 'ok' }).f)).status).toBe(500)
    const second = fake({}, undefined, { mindloop_pay_done: 'ok' })
    expect((await post(same, second.f)).status).toBe(200) // то же обновление во второй раз не считаем уже виденным
    expect(second.db).toHaveLength(1)
    const back = fake({}, undefined, { mindloop_pay_refund: 'ok' })
    await post(paid('refunded_payment'), back.f)
    expect(back.db[0]).toEqual({ method: 'mindloop_pay_refund', body: { p_charge: 'ch1' } })
  })
  it('без секрета вебхука оплату не принимаем', async () => {
    const t = fake({}, undefined, { mindloop_pay_done: 'ok' })
    expect((await handle(new Request(URL_, { method: 'POST', body: JSON.stringify(paid('successful_payment')) }), env, t.f, NOW)).status).toBe(401)
    expect(t.db).toEqual([])
  })
  it('/refund, /shop и /reply слушаются только автора', async () => {
    const mine = { mindloop_is_owner: true, mindloop_pay_who: 42, mindloop_pay_refund: 'ok', mindloop_shop_set: 'on' }
    const a = fake({}, undefined, mine)
    await post(msg('/refund ch1'), a.f)
    expect(a.calls[0]).toEqual({ method: 'refundStarPayment', body: { user_id: 42, telegram_payment_charge_id: 'ch1' } })
    expect(a.calls.map((c) => c.body.chat_id)).toEqual([undefined, 42, 7])
    const fail = fake({ refundStarPayment: 400 }, undefined, mine)
    await post(msg('/refund ch1'), fail.f)
    expect(fail.db.map((c) => c.method)).not.toContain('mindloop_pay_refund')
    const on = fake({}, undefined, mine)
    await post(msg('/shop on'), on.f)
    expect(on.db.at(-1)).toEqual({ method: 'mindloop_shop_set', body: { p_owner: 7, p_on: true } })
    const re = fake({}, undefined, mine)
    await post(msg('/reply 42 Плюс <открыт>'), re.f)
    expect(re.calls[0]?.body).toMatchObject({ chat_id: 42, text: 'Ответ автора Mindloop:\n\nПлюс &lt;открыт&gt;' })
    for (const [k, text] of ['/refund ch1', '/shop on', '/reply 42 привет'].entries()) {
      const b = fake({}, undefined, { ...mine, mindloop_is_owner: false })
      await post(msg(text, { id: 100 + k, type: 'private' }), b.f)
      expect(b.calls.map((c) => c.body.text)).toEqual([TEXTS.other])
      expect(b.db.map((c) => c.method)).toEqual(['mindloop_is_owner'])
    }
  })
  it('/paysupport: вопрос уходит автору вместе с покупками, разметка игрока обезврежена, чаще раза в минуту — нет', async () => {
    const base = { mindloop_owner_id: 1, mindloop_pay_list: [{ charge: 'ch1', tg_id: 7, item: 'forever', stars: 500, day: '2026-12-29', refunded: false }] }
    const t = fake({}, undefined, base)
    await post(msg('/paysupport'), t.f)
    await post(msg('/paysupport Не <b>открылся'), t.f)
    await post(msg('/paysupport ещё'), t.f)
    expect(t.calls.map((c) => [c.body.chat_id, c.body.text])).toEqual([[7, TEXTS.support], [1, expect.stringContaining('/refund ch1')], [7, TEXTS.supportSent], [7, TEXTS.supportFail]])
    expect(t.calls[1]?.body.text).toContain('Не &lt;b&gt;открылся')
  })
})
