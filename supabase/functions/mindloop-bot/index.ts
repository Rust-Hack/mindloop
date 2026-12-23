// Ответы бота Mindloop в личном чате: /start (картинка), /help, /invite, /privacy, /stop и подсказка на любой другой текст.
// Supabase Edge Function «mindloop-bot», один файл: его целиком вставляют в редактор функций, его же гоняет tests/bot.test.ts.
// Только отвечает: сам никому не пишет, в базу не ходит, сообщения не сохраняет и не логирует.
// Единственный секрет — MINDLOOP_BOT_TOKEN (кладёт владелец: Edge Functions → Secrets). Секрет вебхука выводится из него.
// Включение: открыть адрес функции с ?setup=1. Пока токена нет — «not_configured».

export const APP = 'https://t.me/mindloop_brain_bot?startapp'
export const PHOTO = 'https://rust-hack.github.io/mindloop/bot/start.jpg?v=2'
/** Кнопка у поля ввода — прямой адрес игры: со ссылкой t.me игра с неё не запускалась (23.12.2026). */
export const GAME = 'https://rust-hack.github.io/mindloop/'
const LEARN = `${APP}=learn`
export const INVITE = 'Сыграем в Mindloop? У нас будут одинаковые задания на сегодня. Пройдём их примерно за 4 минуты и сравним результаты.'
export const SHARE = `https://t.me/share/url?url=${encodeURIComponent(APP)}&text=${encodeURIComponent(INVITE)}`
export const TEXTS = {
  start: 'В <b>Mindloop</b> каждый день три задания на память, внимание и счёт. Один вызов занимает около 4 минут.\n\nСегодня спрячь три значка в капсулу. Завтра попробуй их вспомнить.',
  help: '<b>Вызов дня.</b> Нажми «Играть» и пройди три задания. Сегодня они у всех одинаковые, поэтому можно сравнить результаты с друзьями.\n\n<b>Капсула.</b> Спрячь три значка сегодня и попробуй вспомнить их завтра.\n\n<b>Копилка.</b> Открой карточку со словом или столицей, ответь про себя и нажми «Показать ответ».\n\nСвои результаты найдёшь в разделе «Мой путь».',
  invite: 'Отправь другу ссылку на игру. Сегодня у вас будут одинаковые задания, и результаты можно сравнить.',
  privacy: 'Бот отвечает на сообщения в личном чате и не сохраняет их. Прогресс и карточки хранятся на твоём устройстве. Включишь копию в «Настройках» — она ляжет ещё и в твоё личное облако Telegram.\n\nЕсли подключишь друзей, на сервер уйдут имя, номер игрока, серия и результат вызова. Если отдельно включишь показ в чате — ещё и номер чата.\n\nИтоги теста ты проверяешь и отправляешь сам.',
  stop: 'Mindloop отвечает, только когда ты ему пишешь. Напоминаний и рассылок сейчас нет.',
  other: 'Чтобы сыграть, нажми «Играть». Правила и Копилка — в /help.',
}
/** Тексты профиля: длинный виден в пустом чате, короткий — в профиле бота. */
export const ABOUT = {
  description: 'В Mindloop каждый день три задания на память, внимание и счёт. Вызов занимает около 4 минут. Задания у всех одинаковые, так что можно сравнить результат с друзьями.\n\nВ капсулу можно спрятать три значка и попробовать вспомнить их завтра. А в «Копилке» — проверить, помнишь ли ты английские слова и столицы.\n\nНажми «Играть», чтобы открыть вызов дня.',
  short: 'Три задания на память и внимание за 4 минуты. Сыграй в вызов дня и сравни результат с друзьями.',
}
interface Button { text: string; url: string }
const PLAY: Button = { text: 'Играть', url: APP }
const CARDS: Button = { text: 'Копилка · слова и столицы', url: LEARN }
/** Кнопки под ответом, каждая своим рядом. Где отвечать нечем — без кнопок. */
export const BUTTONS: Record<keyof typeof TEXTS, Button[]> = {
  start: [PLAY, CARDS, { text: 'Позвать друга', url: SHARE }],
  help: [PLAY, CARDS],
  invite: [{ text: 'Выбрать чат', url: SHARE }],
  privacy: [],
  stop: [],
  other: [PLAY],
}
const keys = (k: keyof typeof TEXTS) => (BUTTONS[k].length > 0 ? { reply_markup: { inline_keyboard: BUTTONS[k].map((b) => [b]) } } : {})
const COMMANDS = [
  { command: 'start', description: 'Начать' }, { command: 'help', description: 'Как играть' },
  { command: 'invite', description: 'Позвать друга' }, { command: 'privacy', description: 'Данные и приватность' },
]

export interface Env { token: string; supabaseUrl: string }
type Fetch = (url: string, init: RequestInit) => Promise<Response>
interface Message { text?: unknown; chat?: { id?: unknown; type?: unknown }; from?: { is_bot?: unknown } }

const json = (o: unknown, status = 200): Response => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } })

/** Секрет вебхука: по нему отличаем Telegram от чужих запросов. Нигде не выводится. */
export async function webhookSecret(token: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(token), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode('mindloop-webhook-v1')))
  return [...sig].map((b) => b.toString(16).padStart(2, '0')).join('')
}
function same(a: string | null, b: string): boolean {
  if (a === null || a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

async function tg(env: Env, method: string, body: object, f: Fetch): Promise<{ ok: boolean; code: number; result?: Record<string, unknown> }> {
  try {
    const r = await f(`https://api.telegram.org/bot${env.token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(7000) })
    const j = (await r.json().catch(() => null)) as { ok?: boolean; result?: Record<string, unknown> } | null
    return { ok: j?.ok === true, code: r.status, ...(j?.result ? { result: j.result } : {}) }
  } catch {
    return { ok: false, code: 0 }
  }
}
const say = (env: Env, chat: number, k: keyof typeof TEXTS, f: Fetch) =>
  tg(env, 'sendMessage', { chat_id: chat, text: TEXTS[k], parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...keys(k) }, f)

// Память живёт, пока жив экземпляр функции. Этого хватает: защищаемся от повторной доставки и от ответа на каждое слово подряд.
const seen = new Set<number>()
const hinted = new Map<number, number>()
const HINT_MS = 60_000
let lastSetup = 0
/** Только для проверок. */
export const forget = (): void => { seen.clear(); hinted.clear(); lastSetup = 0 }

async function onMessage(m: Message, env: Env, f: Fetch, now: number): Promise<void> {
  const chat = m.chat?.id
  if (typeof chat !== 'number' || m.chat?.type !== 'private' || m.from?.is_bot === true) return // в группах молчим
  const cmd = typeof m.text === 'string' ? /^\/([a-z_]{1,32})(?:@\w+)?(?:\s|$)/i.exec(m.text)?.[1]?.toLowerCase() : undefined
  if (cmd === 'start') {
    const r = await tg(env, 'sendPhoto', { chat_id: chat, photo: PHOTO, caption: TEXTS.start, parse_mode: 'HTML', ...keys('start') }, f)
    // Картинка не открылась — ответ всё равно придёт. Молчим, если бота заблокировали (403), просят подождать (429)
    // или ответа не дождались (0): фото могло дойти, второе сообщение было бы лишним.
    if (!r.ok && ![0, 403, 429].includes(r.code)) await say(env, chat, 'start', f)
    return
  }
  if (cmd === 'help' || cmd === 'invite' || cmd === 'privacy' || cmd === 'stop') { await say(env, chat, cmd, f); return }
  if (typeof m.text !== 'string') return // фото, стикеры, голосовые пропускаем
  if (now - (hinted.get(chat) ?? -HINT_MS) < HINT_MS) return
  if (hinted.size > 5000) hinted.clear()
  hinted.set(chat, now)
  await say(env, chat, 'other', f)
}

async function setup(env: Env, f: Fetch, now: number): Promise<Response> {
  if (now - lastSetup < 5000) return json({ status: 'wait' })
  lastSetup = now
  const url = `${env.supabaseUrl.replace(/\/+$/, '')}/functions/v1/mindloop-bot` // только свой адрес, из запроса его не берём
  if (!url.startsWith('https://')) return json({ status: 'bad_url' })
  // Чужой бот по ошибке в секретах: вебхук сломал бы его, поэтому сначала сверяем имя.
  const me = await tg(env, 'getMe', {}, f)
  if (!me.ok) return json({ status: 'telegram_error', code: me.code })
  if (me.result?.username !== 'mindloop_brain_bot') return json({ status: 'wrong_bot' })
  const r = await tg(env, 'setWebhook', { url, secret_token: await webhookSecret(env.token), allowed_updates: ['message'], drop_pending_updates: true }, f)
  if (!r.ok) return json({ status: 'telegram_error', code: r.code })
  const [commands, menu, description, short] = await Promise.all([
    tg(env, 'setMyCommands', { commands: COMMANDS }, f),
    tg(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Играть', web_app: { url: GAME } } }, f),
    tg(env, 'setMyDescription', { description: ABOUT.description }, f),
    tg(env, 'setMyShortDescription', { short_description: ABOUT.short }, f),
  ])
  return json({ status: 'ok', commands: commands.ok, menu: menu.ok, description: description.ok, short: short.ok })
}

export async function handle(req: Request, env: Env, f: Fetch = fetch, now = Date.now()): Promise<Response> {
  if (!env.token) return json({ status: 'not_configured' })
  if (req.method === 'GET' && new URL(req.url).searchParams.get('setup') === '1') return setup(env, f, now)
  if (req.method !== 'POST') return json({ status: 'bad_request' }, 405)
  if (!same(req.headers.get('x-telegram-bot-api-secret-token'), await webhookSecret(env.token))) return json({ status: 'forbidden' }, 401)
  // Дальше всегда 200: иначе Telegram будет присылать то же самое снова и снова.
  try {
    const u = (await req.json()) as { update_id?: unknown; message?: Message } | null
    if (u && typeof u.update_id === 'number' && u.message && !seen.has(u.update_id)) {
      if (seen.size > 5000) seen.clear()
      seen.add(u.update_id)
      await onMessage(u.message, env, f, now)
    }
  } catch { /* не разобрали — молчим */ }
  return json({ status: 'ok' })
}

interface DenoLike { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void }
const deno = (globalThis as { Deno?: DenoLike }).Deno
deno?.serve((req) => handle(req, { token: deno.env.get('MINDLOOP_BOT_TOKEN') ?? '', supabaseUrl: deno.env.get('SUPABASE_URL') ?? '' }))
