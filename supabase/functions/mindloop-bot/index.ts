// Ответы бота Mindloop в личном чате: /start (картинка), /help, /invite, /privacy, /stop и подсказка на любой другой текст.
// Supabase Edge Function «mindloop-bot», один файл: его целиком вставляют в редактор функций, его же гоняет tests/bot.test.ts.
// Сам пишет тем, у кого в игре включены напоминания: не чаще раза в день (кому и когда — решает база, mindloop-2.sql).
// Сообщения «Написать о проблеме» пересылает автору игры: его номер лежит в базе, не здесь.
// Сообщения не сохраняет и не логирует. Секрет MINDLOOP_BOT_TOKEN кладёт владелец (Edge Functions → Secrets), секрет вебхука выводится из него;
// ключ базы SUPABASE_SERVICE_ROLE_KEY функция получает от Supabase сама.
// Продаёт «Mindloop Плюс» за звёзды Telegram, если автор включил продажи (/shop on; покупки и цены — в базе, mindloop-4.sql).
// Адреса: POST — Telegram; POST ?game=1 и ?shop=1 — игра (подпись Telegram внутри); POST ?tick=1 — расписание; POST ?notes=1 — переслать автору новые сообщения.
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
  privacy: 'Бот отвечает на сообщения в личном чате и не сохраняет их. Прогресс и карточки хранятся на твоём устройстве, а копия — в твоём личном облаке Telegram. Нам она не видна, выключить её можно в «Настройках».\n\nЕсли подключишь друзей, на сервер уйдут имя, номер игрока, серия и результат вызова. Если отдельно включишь показ в чате — ещё и номер чата.\n\nНапоминания у новых игроков включены сразу, если Telegram разрешает боту писать. Для них храним твой номер в Telegram, день последней игры, серию и день капсулы. Выключить: /stop или «Настройки» в игре — и мы это удалим.\n\nЕсли напишешь о проблеме из игры или в ней случится ошибка, автору придёт текст, версия и вид телефона, без имени и номера. Ещё считаем, сколько людей пришло и вернулось: только числа, без имён и номеров. Итоги теста ты проверяешь и отправляешь сам.\n\nПро покупки за звёзды храним номер в Telegram, что куплено, сколько звёзд, день и номер платежа: без этого звёзды не вернуть.',
  stop: 'Напоминания выключены. Включить их снова можно в игре: «Настройки» → «Напоминания».',
  stopFail: 'Сейчас не получилось выключить напоминания. Отправь /stop ещё раз через минуту.',
  capsule: 'Твоя капсула ждёт. Попробуешь вспомнить, что в ней?\n\nВыключить напоминания: /stop',
  terms: '<b>Mindloop Плюс</b> открывает в игре прошлые вызовы, «Флаги» и щит серии. На сравнение результатов с друзьями он не влияет. Всё остальное в игре бесплатно.\n\nПлатишь звёздами Telegram один раз. Плюс на 30 дней сам не продлевается. «Сказать спасибо» — просто поддержка, она ничего не открывает.\n\nПлюс привязан к твоему Telegram и работает на всех твоих устройствах. Что-то не так с оплатой или хочешь вернуть звёзды — напиши /paysupport.',
  support: 'Вопрос об оплате? Напиши одним сообщением команду и что случилось, например:\n\n/paysupport Оплатил, а Плюс не открылся\n\nАвтор игры увидит сообщение и твои последние покупки и ответит здесь.',
  supportSent: 'Передал автору игры. Ответ придёт сюда.',
  supportFail: 'Сейчас не получилось передать. Попробуй ещё раз через минуту.',
  bought: 'Готово, Mindloop Плюс открыт. Спасибо, что поддерживаешь игру!',
  thanks: 'Спасибо! Твои звёзды помогут сделать игру лучше.',
  refunded: 'Звёзды за покупку в Mindloop вернулись.',
  other: 'Чтобы сыграть, нажми «Играть». Правила и Копилка — в /help.',
}
/** Напоминание о серии: число дней подставляем со склонением. */
export function streakText(n: number): string {
  const d = n % 10, h = n % 100
  const w = h > 10 && h < 15 ? 'дней' : d === 1 ? 'день' : d > 1 && d < 5 ? 'дня' : 'дней'
  return `Серия — ${n} ${w}. Сегодняшний вызов ещё не сыгран, он занимает около 4 минут.\n\nВыключить напоминания: /stop`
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
  stopFail: [],
  capsule: [{ text: 'Открыть игру', url: APP }],
  terms: [],
  support: [],
  supportSent: [],
  supportFail: [],
  bought: [{ text: 'Открыть игру', url: APP }],
  thanks: [],
  refunded: [],
  other: [PLAY],
}
/** `from` — метка из ссылки на бота (`?start=karaklik`): кнопка «Играть» передаёт её игре, чтобы посчитать, откуда пришли. */
const keys = (k: keyof typeof TEXTS, from = '') => (BUTTONS[k].length > 0 ? { reply_markup: { inline_keyboard: BUTTONS[k].map((b) => [from && b.url === APP ? { ...b, url: `${APP}=${from}` } : b]) } } : {})
const SOURCE = /^\/start\s+([a-z0-9_]{2,24})\s*$/i
/** Метка источника; `learn` и приглашение друга (`f` и 10 знаков) — не метки. */
export const sourceOf = (text: string): string => { const s = SOURCE.exec(text)?.[1]?.toLowerCase() ?? ''; return s === 'learn' || /^f[0-9a-f]{10}$/.test(s) ? '' : s }

export interface Count { day: string; event: string; source: string; n: number }
/** Сводка для автора: всего за неделю, по дням и откуда пришли. */
export function statsText(all: Count[]): string {
  if (all.length === 0) return 'За неделю пока ничего не посчитано.'
  const rows: Count[] = []
  const trials: Count[] = []
  for (const r of all) (r.source === 'bot_mindloop_test' ? trials : rows).push(r)
  const trial = (event: string) => trials.reduce((s, r) => s + (r.event === event ? r.n : 0), 0)
  const sum = (event: string, f: (r: Count) => boolean = () => true) => rows.reduce((s, r) => s + (r.event === event && f(r) ? r.n : 0), 0)
  const days = [...new Set(rows.map((r) => r.day))].sort().reverse()
  const from = [...new Set(rows.filter((r) => r.event === 'new').map((r) => r.source))].map((s) => ({ s, n: sum('new', (r) => r.source === s), done: sum('done', (r) => r.source === s), next: sum('next', (r) => r.source === s) })).sort((a, b) => b.n - a.n).slice(0, 10)
  const parts = ['Mindloop за 7 дней', `Новых телефонов: ${sum('new')}\nНачали первый вызов: ${sum('start')}\nПрошли его: ${sum('done')}\nВернулись на следующий день: ${sum('next')}\nВернулись через неделю: ${sum('week')}`]
  if (days.length) parts.push(`По дням (заходили / новых)\n${days.map((d) => `${d.slice(8, 10)}.${d.slice(5, 7)}: ${sum('open', (r) => r.day === d)} / ${sum('new', (r) => r.day === d)}`).join('\n')}`)
  if (from.length) parts.push(`Откуда (новых / прошли / вернулись)\n${from.map((x) => `${x.s}: ${x.n} / ${x.done} / ${x.next}`).join('\n')}`)
  if (trials.length) parts.push([
    'Пробы команды · отдельно от зрителей',
    'Новых телефонов / прошли / вернулись на следующий день',
    `bot_mindloop_test: ${trial('new')} / ${trial('done')} / ${trial('next')}`,
    `Входов за все дни: ${trial('open')} · начали: ${trial('start')} · вернулись через неделю: ${trial('week')}`,
  ].join('\n'))
  return parts.join('\n\n')
}
const COMMANDS = [
  { command: 'start', description: 'Начать' }, { command: 'help', description: 'Как играть' },
  { command: 'invite', description: 'Позвать друга' }, { command: 'privacy', description: 'Данные и приватность' }, { command: 'stop', description: 'Выключить напоминания' },
]

export interface Env { token: string; supabaseUrl: string; /** Ключ базы: с ним видны только функции напоминаний. */ dbKey?: string }
type Fetch = (url: string, init: RequestInit) => Promise<Response>
/** Что продаём. Название и описание видны в окне оплаты Telegram. */
export const ITEMS = {
  month: { title: 'Mindloop Плюс на 30 дней', about: 'Прошлые вызовы, «Флаги» и щит серии. Сам не продлевается.' },
  forever: { title: 'Mindloop Плюс навсегда', about: 'Прошлые вызовы, «Флаги» и щит серии. Платишь один раз.' },
  thanks: { title: 'Сказать спасибо', about: 'Поддержка игры. Ничего не открывает.' },
} as const
type ItemId = keyof typeof ITEMS
const PAYLOAD = 'mindloop:'
const itemOf = (x: unknown): ItemId | null => (typeof x === 'string' && Object.hasOwn(ITEMS, x) ? (x as ItemId) : null)
const paidFor = (payload: unknown): ItemId | null => (typeof payload === 'string' && payload.startsWith(PAYLOAD) ? itemOf(payload.slice(PAYLOAD.length)) : null)
interface Payment { currency?: unknown; total_amount?: unknown; invoice_payload?: unknown; telegram_payment_charge_id?: unknown }
interface Checkout extends Payment { id?: unknown; from?: { id?: unknown } }
interface Message { successful_payment?: Payment; refunded_payment?: Payment; text?: unknown; chat?: { id?: unknown; type?: unknown }; from?: { id?: unknown; is_bot?: unknown } }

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

async function tg(env: Env, method: string, body: object, f: Fetch): Promise<{ ok: boolean; code: number; result?: Record<string, unknown> | string }> {
  try {
    const r = await f(`https://api.telegram.org/bot${env.token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(7000) })
    const j = (await r.json().catch(() => null)) as { ok?: boolean; result?: Record<string, unknown> | string } | null
    return { ok: j?.ok === true, code: r.status, ...(j?.result ? { result: j.result } : {}) }
  } catch {
    return { ok: false, code: 0 }
  }
}
/** Вызов функции базы. null — база не ответила. */
async function db<T>(env: Env, fn: string, body: object, f: Fetch): Promise<T | null> {
  if (!env.dbKey) return null
  try {
    const headers: Record<string, string> = { apikey: env.dbKey, 'Content-Type': 'application/json' }
    if (env.dbKey.startsWith('eyJ')) headers.Authorization = `Bearer ${env.dbKey}`
    const r = await f(`${env.supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(7000) })
    return r.ok ? ((await r.json()) as T) : null
  } catch {
    return null
  }
}
const say = (env: Env, chat: number, k: keyof typeof TEXTS, f: Fetch, from = '') =>
  tg(env, 'sendMessage', { chat_id: chat, text: TEXTS[k], parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...keys(k, from) }, f)

// Память живёт, пока жив экземпляр функции. Этого хватает: защищаемся от повторной доставки и от ответа на каждое слово подряд.
const seen = new Set<number>()
const hinted = new Map<number, number>()
const asked = new Map<number, number>()
const HINT_MS = 60_000
let lastSetup = 0
/** Только для проверок. */
export const forget = (): void => { seen.clear(); hinted.clear(); asked.clear(); lastSetup = 0 }

const plain = (env: Env, chat: number, text: string, f: Fetch) => tg(env, 'sendMessage', { chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }, f)
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
interface Bought { charge: string; tg_id: number; item: string; stars: number; day: string; refunded: boolean }
const ID = 1e13 // номера в Telegram короче
/** Команды автора: /shop, /shop on, /shop off, /refund <номер платежа>, /reply <номер игрока> <текст>. false — это не автор. */
async function onOwner(cmd: string, rest: string, chat: number, env: Env, f: Fetch): Promise<boolean> {
  if ((await db<boolean>(env, 'mindloop_is_owner', { p_tg: chat }, f)) !== true) return false
  if (cmd === 'shop') {
    if (rest === 'on' || rest === 'off') {
      const r = await db<string>(env, 'mindloop_shop_set', { p_owner: chat, p_on: rest === 'on' }, f)
      await plain(env, chat, r === 'on' ? 'Продажи включены: Плюс видят все.' : r === 'off' ? 'Продажи выключены: Плюс видишь только ты и те, кто уже купил.' : 'База не ответила, ничего не изменилось.', f)
      return true
    }
    const s = await db<{ on: boolean; n: number; stars: number }>(env, 'mindloop_pay_stats', { p_owner: chat }, f)
    await plain(env, chat, s ? `Продажи ${s.on ? 'включены' : 'выключены'}. За 7 дней покупок: ${s.n}, звёзд: ${s.stars}.\n\nВключить: /shop on\nВыключить: /shop off` : 'База не ответила.', f)
    return true
  }
  if (cmd === 'refund') {
    const user = rest ? await db<number>(env, 'mindloop_pay_who', { p_owner: chat, p_charge: rest }, f) : null
    if (typeof user !== 'number') { await plain(env, chat, 'Такой покупки нет, или звёзды за неё уже вернулись.', f); return true }
    const r = await tg(env, 'refundStarPayment', { user_id: user, telegram_payment_charge_id: rest }, f)
    if (!r.ok) { await plain(env, chat, `Telegram не вернул звёзды (код ${r.code}). Покупка осталась.`, f); return true }
    const done = await db<string>(env, 'mindloop_pay_refund', { p_charge: rest }, f)
    if (done === 'ok') await say(env, user, 'refunded', f)
    await plain(env, chat, done === null ? 'Звёзды вернулись, но база не ответила: Плюс у игрока пока открыт. Он закроется, когда до базы дойдёт сообщение Telegram о возврате.' : 'Звёзды вернулись, покупка отменена.', f)
    return true
  }
  const m = /^(\d{1,13})\s+([\s\S]+)$/.exec(rest)
  const to = Number(m?.[1])
  if (!m || !(to > 0 && to < ID)) { await plain(env, chat, 'Нужно так: /reply номер текст', f); return true }
  const r = await plain(env, to, `Ответ автора Mindloop:\n\n${esc(m[2] as string).slice(0, 3000)}`, f)
  await plain(env, chat, r.ok ? 'Ответ отправлен.' : 'Не дошло: игрок закрыл бота.', f)
  return true
}
/** Вопрос об оплате — автору, вместе с последними покупками. Не чаще раза в минуту от одного человека. */
async function onSupport(text: string, chat: number, env: Env, f: Fetch, now: number): Promise<void> {
  if (now - (asked.get(chat) ?? -HINT_MS) < HINT_MS) { await say(env, chat, 'supportFail', f); return }
  const owner = await db<number>(env, 'mindloop_owner_id', {}, f)
  const list = await db<Bought[]>(env, 'mindloop_pay_list', { p_tg: chat }, f)
  const buys = !Array.isArray(list) ? 'Покупки: база не ответила.' : list.length === 0 ? 'Покупок нет.'
    : list.map((b) => `${b.day}, ${itemOf(b.item) ? ITEMS[b.item as ItemId].title : esc(b.item)}, звёзд: ${b.stars}${b.refunded ? ', возвращено' : `\nВернуть: <code>/refund ${esc(b.charge)}</code>`}`).join('\n\n')
  const r = typeof owner === 'number' ? await plain(env, owner, `Вопрос об оплате в Mindloop\n\n${esc(text.slice(0, 1500))}\n\n${buys}\n\nОтветить: <code>/reply ${chat} </code>`, f) : null
  if (r?.ok) { if (asked.size > 5000) asked.clear(); asked.set(chat, now) }
  await say(env, chat, r?.ok ? 'supportSent' : 'supportFail', f)
}

/** Перед списанием Telegram ждёт ответа до 10 секунд: продажи включены, цена та же, Плюса ещё нет. */
async function onCheckout(q: Checkout, env: Env, f: Fetch): Promise<void> {
  const item = paidFor(q.invoice_payload)
  const r = item && q.currency === 'XTR' && typeof q.from?.id === 'number' && typeof q.total_amount === 'number'
    ? await db<{ status: string }>(env, 'mindloop_pay_check', { p_tg: q.from.id, p_item: item, p_stars: q.total_amount }, f) : null
  const why = r?.status === 'owned' ? 'Mindloop Плюс у тебя уже есть.' : r?.status === 'bad_price' ? 'Цена изменилась. Открой покупку в игре ещё раз.' : 'Сейчас купить нельзя. Звёзды не списаны.'
  await tg(env, 'answerPreCheckoutQuery', { pre_checkout_query_id: q.id, ok: r?.status === 'ok', ...(r?.status === 'ok' ? {} : { error_message: why }) }, f)
}
/** Звёзды списаны или возвращены. false — база не записала: ответим ошибкой, и Telegram пришлёт то же ещё раз. */
async function onPaid(m: Message, env: Env, f: Fetch): Promise<boolean> {
  const p = (m.successful_payment ?? m.refunded_payment) as Payment
  const charge = p.telegram_payment_charge_id
  if (typeof charge !== 'string') return true
  if (!m.successful_payment) return (await db<string>(env, 'mindloop_pay_refund', { p_charge: charge }, f)) !== null
  const item = paidFor(p.invoice_payload)
  const user = m.from?.id
  if (!item || p.currency !== 'XTR' || typeof user !== 'number') return true
  const r = await db<string>(env, 'mindloop_pay_done', { p_charge: charge, p_tg: user, p_item: item, p_stars: p.total_amount }, f)
  if (r === 'ok') await say(env, user, item === 'thanks' ? 'thanks' : 'bought', f)
  return r !== null
}

async function onMessage(m: Message, env: Env, f: Fetch, now: number): Promise<void> {
  const chat = m.chat?.id
  if (typeof chat !== 'number' || m.chat?.type !== 'private' || m.from?.is_bot === true) return // в группах молчим
  const cmd = typeof m.text === 'string' ? /^\/([a-z_]{1,32})(?:@\w+)?(?:\s|$)/i.exec(m.text)?.[1]?.toLowerCase() : undefined
  if (cmd === 'start') {
    const from = sourceOf(m.text as string)
    const r = await tg(env, 'sendPhoto', { chat_id: chat, photo: PHOTO, caption: TEXTS.start, parse_mode: 'HTML', ...keys('start', from) }, f)
    // Картинка не открылась — ответ всё равно придёт. Молчим, если бота заблокировали (403), просят подождать (429)
    // или ответа не дождались (0): фото могло дойти, второе сообщение было бы лишним.
    if (!r.ok && ![0, 403, 429].includes(r.code)) await say(env, chat, 'start', f, from)
    return
  }
  if (cmd === 'stop') { await say(env, chat, (await db(env, 'mindloop_remind_off', { p_tg: chat }, f)) === 'off' ? 'stop' : 'stopFail', f); return }
  if (cmd === 'stats') { // только автору: чужому база ничего не отдаёт, и он видит обычную подсказку
    const rows = await db<Count[]>(env, 'mindloop_counts_read', { p_tg: chat, p_days: 7 }, f)
    const boss = await db<boolean>(env, 'mindloop_is_owner', { p_tg: chat }, f)
    const pay = boss === true ? await db<{ on: boolean; n: number; stars: number }>(env, 'mindloop_pay_stats', { p_owner: chat }, f) : null
    if (boss === true) { await tg(env, 'sendMessage', { chat_id: chat, text: `${statsText(Array.isArray(rows) ? rows : [])}${pay && (pay.on || pay.n > 0) ? `\n\nПокупок: ${pay.n}, звёзд: ${pay.stars}` : ''}` }, f); return }
  }
  const rest = typeof m.text === 'string' ? m.text.replace(/^\S+\s*/, '').trim() : ''
  if ((cmd === 'shop' || cmd === 'refund' || cmd === 'reply') && (await onOwner(cmd, rest, chat, env, f))) return
  if (cmd === 'paysupport') { if (rest) await onSupport(rest, chat, env, f, now); else await say(env, chat, 'support', f); return }
  if (cmd === 'terms' || cmd === 'help' || cmd === 'invite' || cmd === 'privacy') { await say(env, chat, cmd, f); return }
  if (typeof m.text !== 'string') return // фото, стикеры, голосовые пропускаем
  if (now - (hinted.get(chat) ?? -HINT_MS) < HINT_MS) return
  if (hinted.size > 5000) hinted.clear()
  hinted.set(chat, now)
  await say(env, chat, 'other', f)
}

const hmac = async (key: Uint8Array<ArrayBuffer>, text: string): Promise<Uint8Array<ArrayBuffer>> => {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text)))
}
const SIGNED_FOR_MS = 48 * 3_600_000
/** Кто открыл игру: номер из строки, подписанной Telegram. null — подпись не сошлась или старше двух суток. */
export async function userOf(initData: unknown, token: string, now: number): Promise<number | null> {
  if (typeof initData !== 'string' || initData.length > 8000) return null
  const q = new URLSearchParams(initData)
  const hash = q.get('hash')
  q.delete('hash')
  const check = [...q].map(([k, v]) => `${k}=${v}`).sort().join('\n')
  const sig = await hmac(await hmac(new TextEncoder().encode('WebAppData'), token), check)
  if (!same(hash, [...sig].map((b) => b.toString(16).padStart(2, '0')).join(''))) return null
  const age = now - Number(q.get('auth_date')) * 1000
  if (!(age > -300_000 && age < SIGNED_FOR_MS)) return null
  try {
    const id = (JSON.parse(q.get('user') ?? 'null') as { id?: unknown } | null)?.id
    return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : null
  } catch { return null }
}

const CORS = { 'Access-Control-Allow-Origin': new URL(GAME).origin, Vary: 'Origin' }
const day = (x: unknown): string | null => (typeof x === 'string' && /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x) ? x : null)
/** Игра включает, обновляет или выключает напоминания. Ответ: {status: on / off / denied / fail}. */
async function onGame(req: Request, env: Env, f: Fetch, now: number): Promise<Response> {
  const answer = (status: string) => new Response(JSON.stringify({ status }), { headers: { 'Content-Type': 'application/json', ...CORS } })
  let b: Record<string, unknown>
  try { b = ((await req.json()) ?? {}) as Record<string, unknown> } catch { return answer('denied') }
  const user = await userOf(b.initData, env.token, now)
  if (user === null) return answer('denied')
  const r = b.act === 'off' ? await db<string>(env, 'mindloop_remind_off', { p_tg: user }, f)
    : await db<string>(env, 'mindloop_remind_set', { p_tg: user, p_turn_on: b.act === 'on', p_played: day(b.played), p_streak: typeof b.streak === 'number' && Number.isInteger(b.streak) ? Math.max(0, Math.min(3650, b.streak)) : 0, p_capsule: day(b.capsule) }, f)
  return answer(r === 'on' || r === 'off' ? r : 'fail')
}

/** Магазин для игры: act 'state' — цены и есть ли Плюс, act 'invoice' — ссылка на оплату. Нет базы или продажи выключены — {on:false}. */
async function onShop(req: Request, env: Env, f: Fetch, now: number): Promise<Response> {
  const answer = (o: object) => new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json', ...CORS } })
  let b: Record<string, unknown>
  try { b = ((await req.json()) ?? {}) as Record<string, unknown> } catch { return answer({ status: 'denied' }) }
  const user = await userOf(b.initData, env.token, now)
  if (user === null) return answer({ status: 'denied' })
  if (b.act !== 'invoice') {
    const s = await db<object>(env, 'mindloop_shop_state', { p_tg: user }, f)
    return answer(s ? { status: 'ok', shop: s } : { status: 'fail' })
  }
  const item = itemOf(b.item)
  if (!item) return answer({ status: 'bad_item' })
  const c = await db<{ status: string; stars?: number }>(env, 'mindloop_pay_check', { p_tg: user, p_item: item }, f)
  if (c?.status !== 'ok') return answer({ status: c?.status ?? 'fail' })
  const { title, about } = ITEMS[item]
  const r = await tg(env, 'createInvoiceLink', { title, description: about, payload: PAYLOAD + item, currency: 'XTR', prices: [{ label: title, amount: c.stars }] }, f)
  return answer(r.ok && typeof r.result === 'string' ? { status: 'ok', link: r.result } : { status: 'fail' })
}

const BATCH = 25
const TICK = 1000 // столько за один запуск: 40 секунд; за вечер запусков 12
interface Due { tg_id: number; what: string; streak: number }
/** Расписание: база говорит, кому сегодня ещё не писали. По 25 в секунду — предел Telegram на рассылку 30. */
async function onTick(env: Env, f: Fetch, wait: (ms: number) => Promise<unknown>): Promise<Response> {
  const due = (await db<Due[]>(env, 'mindloop_remind_due', { p_max: TICK }, f)) ?? []
  let sent = 0
  for (let i = 0; i < due.length; i += BATCH) {
    if (i > 0) await wait(1000)
    const codes = await Promise.all(due.slice(i, i + BATCH).map(async (d) => {
      const r = d.what === 'streak' ? await tg(env, 'sendMessage', { chat_id: d.tg_id, text: streakText(d.streak), ...keys('capsule') }, f) : await say(env, d.tg_id, 'capsule', f)
      if (r.ok) sent++
      else if (r.code === 403) await db(env, 'mindloop_remind_off', { p_tg: d.tg_id }, f) // бота закрыли: больше не пишем
      return r.code
    }))
    if (codes.includes(429)) break // просят притормозить: остальным напомним завтра
  }
  return json({ status: 'ok', sent })
}

interface Note { tg_id: number; id: number; version: string; platform: string; body: string }
const PHONE: Record<string, string> = { ios: 'айфон', android: 'андроид', android_x: 'андроид', web: 'браузер', weba: 'браузер', webk: 'браузер', tdesktop: 'компьютер', macos: 'компьютер' }
/** Новые сообщения о проблемах — автору, по одному. База отдаёт каждое один раз; не дошло — возвращаем, придёт в следующий раз. */
async function onNotes(env: Env, f: Fetch): Promise<void> {
  const got = await db<Note[]>(env, 'mindloop_notes_take', { p_max: 10 }, f)
  const notes = Array.isArray(got) ? got : []
  for (const [i, n] of notes.entries()) {
    const r = await tg(env, 'sendMessage', { chat_id: n.tg_id, text: `Сообщение о проблеме в Mindloop\n\n${n.body}\n\n${PHONE[n.platform] ?? 'другое устройство'}, версия ${n.version}`, link_preview_options: { is_disabled: true } }, f)
    if (!r.ok) { await db(env, 'mindloop_notes_back', { p_ids: notes.slice(i).map((x) => x.id) }, f); return }
  }
}

async function setup(env: Env, f: Fetch, now: number): Promise<Response> {
  if (now - lastSetup < 5000) return json({ status: 'wait' })
  lastSetup = now
  const url = `${env.supabaseUrl.replace(/\/+$/, '')}/functions/v1/mindloop-bot` // только свой адрес, из запроса его не берём
  if (!url.startsWith('https://')) return json({ status: 'bad_url' })
  // Чужой бот по ошибке в секретах: вебхук сломал бы его, поэтому сначала сверяем имя.
  const me = await tg(env, 'getMe', {}, f)
  if (!me.ok) return json({ status: 'telegram_error', code: me.code })
  if ((me.result as Record<string, unknown> | undefined)?.username !== 'mindloop_brain_bot') return json({ status: 'wrong_bot' })
  const r = await tg(env, 'setWebhook', { url, secret_token: await webhookSecret(env.token), allowed_updates: ['message', 'pre_checkout_query'], drop_pending_updates: true }, f)
  if (!r.ok) return json({ status: 'telegram_error', code: r.code })
  const [commands, menu, description, short] = await Promise.all([
    tg(env, 'setMyCommands', { commands: COMMANDS }, f),
    tg(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Играть', web_app: { url: GAME } } }, f),
    tg(env, 'setMyDescription', { description: ABOUT.description }, f),
    tg(env, 'setMyShortDescription', { short_description: ABOUT.short }, f),
  ])
  return json({ status: 'ok', commands: commands.ok, menu: menu.ok, description: description.ok, short: short.ok })
}

export async function handle(req: Request, env: Env, f: Fetch = fetch, now = Date.now(), wait: (ms: number) => Promise<unknown> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<Response> {
  if (!env.token) return json({ status: 'not_configured' })
  const q = new URL(req.url).searchParams
  if (req.method === 'GET' && q.get('setup') === '1') return setup(env, f, now)
  if (req.method !== 'POST') return json({ status: 'bad_request' }, 405)
  if (q.get('game') === '1') return onGame(req, env, f, now)
  if (q.get('shop') === '1') return onShop(req, env, f, now)
  if (q.get('notes') === '1') { await onNotes(env, f); return json({ status: 'ok' }) }
  if (q.get('tick') === '1') { await onNotes(env, f); return onTick(env, f, wait) }
  if (!same(req.headers.get('x-telegram-bot-api-secret-token'), await webhookSecret(env.token))) return json({ status: 'forbidden' }, 401)
  // Дальше 200, кроме незаписанной оплаты: иначе Telegram будет присылать то же самое снова и снова.
  try {
    const u = (await req.json()) as { update_id?: unknown; message?: Message; pre_checkout_query?: Checkout } | null
    if (u?.pre_checkout_query) { await onCheckout(u.pre_checkout_query, env, f); return json({ status: 'ok' }) }
    if (u?.message?.successful_payment || u?.message?.refunded_payment) return (await onPaid(u.message, env, f)) ? json({ status: 'ok' }) : json({ status: 'retry' }, 500)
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
const edge = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime
deno?.serve((req) => {
  const p = handle(req, { token: deno.env.get('MINDLOOP_BOT_TOKEN') ?? '', supabaseUrl: deno.env.get('SUPABASE_URL') ?? '', dbKey: deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '' })
  edge?.waitUntil(p) // расписание ждёт ответа всего пару секунд, а рассылка идёт дольше: доводим её до конца
  return p
})
