import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { CONFIG } from '../src/config.ts'
import { ABOUT, APP, BUTTONS, INVITE, PHOTO, SHARE, TEXTS, forget, handle, webhookSecret } from '../supabase/functions/mindloop-bot/index.ts'

const env = { token: '1:test', supabaseUrl: 'https://x.supabase.co' }
const URL_ = 'https://x.supabase.co/functions/v1/mindloop-bot'
interface Call { method: string; body: Record<string, unknown> }
/** Поддельный Telegram: запоминает вызовы, `bad` — какие методы и с каким кодом отказать. */
function fake(bad: Record<string, number> = {}, username = 'mindloop_brain_bot') {
  const calls: Call[] = []
  const f = async (url: string, init: RequestInit): Promise<Response> => {
    const method = url.split('/').pop() as string
    calls.push({ method, body: JSON.parse(init.body as string) as Record<string, unknown> })
    if (bad[method] === 0) throw new Error('нет сети')
    const code = bad[method] ?? 200
    return new Response(JSON.stringify({ ok: code === 200, result: method === 'getMe' ? { username } : {} }), { status: code })
  }
  return { calls, f }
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
    expect(t.calls[3]?.body).toEqual({ menu_button: { type: 'web_app', text: 'Играть', web_app: { url: CONFIG.tgAppLink } } })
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
