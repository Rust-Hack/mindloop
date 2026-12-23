import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { CONFIG } from '../src/config.ts'
import { streakText, ABOUT, APP, BUTTONS, INVITE, PHOTO, SHARE, TEXTS, forget, handle, webhookSecret } from '../supabase/functions/mindloop-bot/index.ts'

const env = { token: '1:test', supabaseUrl: 'https://x.supabase.co', dbKey: 'service' }
const URL_ = 'https://x.supabase.co/functions/v1/mindloop-bot'
interface Call { method: string; body: Record<string, unknown> }
/** Поддельный Telegram: запоминает вызовы, `bad` — какие методы и с каким кодом отказать. */
function fake(bad: Record<string, number> = {}, username = 'mindloop_brain_bot', base: Record<string, unknown> = { mindloop_remind_off: 'off', mindloop_remind_set: 'on' }) {
  base = { mindloop_notes_take: [], ...base }
  const calls: Call[] = []
  const db: Call[] = []
  const f = async (url: string, init: RequestInit): Promise<Response> => {
    const method = url.split('/').pop() as string
    if (method in base) { db.push({ method, body: JSON.parse(init.body as string) as Record<string, unknown> }); return new Response(JSON.stringify(base[method]), { status: bad[method] ?? 200 }) }
    calls.push({ method, body: JSON.parse(init.body as string) as Record<string, unknown> })
    if (bad[method] === 0) throw new Error('нет сети')
    const code = bad[method] ?? 200
    return new Response(JSON.stringify({ ok: code === 200, result: method === 'getMe' ? { username } : {} }), { status: code })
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
    expect(t.calls[1]?.body).toMatchObject({ url: URL_, allowed_updates: ['message'], secret_token: await webhookSecret(env.token) })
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
})
