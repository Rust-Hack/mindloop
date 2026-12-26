// Друзья: что делает игра, когда человек согласился. Личность, регистрация, отправка результата, чат. Приглашение принимает только кнопка «Добавить».
// Всё, что идёт в сеть, не мешает игре: ошибка сети — просто «нет связи», повторим при следующем входе.
import { addDays } from './lib/dates'
import { NAME_MAX, cleanName, emptyFriends, sharePercent, squaresCode, unsentDays, type FriendsData } from './lib/friends'
import { createClient, DB, playedCount, type Client, type FriendsToday, type Me, type NetFail, type NetResult } from './net'
import { streakInfo } from './lib/score'
import { NET_MODE, TEST, TEST_CHAT, TEST_FRIENDS, TEST_OFFLINE, TEST_TGNAME, getFriends, getSave, setFriends, today } from './state'
import { chatInstance, cloudGet, cloudRead, cloudSet, hasCloud, inviteFromParam, startParam, tgFirstName } from './telegram'

const CLOUD_KEY = 'mindloop_me'

let clientP: Promise<Client | null> | null = null
/** Один клиент на страницу: настоящий, поддельный (`net=mock`) или никакой (тестовый режим без net). */
export function client(): Promise<Client | null> {
  clientP ??= (async () => {
    if (NET_MODE === 'off') return null
    if (NET_MODE === 'mock') {
      const m = await import('./netMock')
      if (TEST_FRIENDS) m.mockSeed(TEST_FRIENDS)
      if (TEST_OFFLINE) m.mockControl.offline = true
      if (window.mindloop) window.mindloop.net = {
        offline: (on) => { m.mockControl.offline = on },
        delay: (ms) => { m.mockControl.delayMs = ms },
        reset: () => m.mockReset(),
        log: m.mockControl.log,
      }
      return createClient({ url: DB.url, key: DB.key, fetch: m.mockFetch, timeoutMs: 1500 })
    }
    return createClient({ url: DB.url, key: DB.key })
  })()
  return clientP
}

const randomHex = (bytes: number): string => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')

/** Случайный номер вида uuid v4; `crypto.randomUUID` нет на iOS до 15.4. */
const newId = (): string => {
  const h = randomHex(16)
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20)}`
}

export const defaultName = (): string => cleanName((TEST ? TEST_TGNAME : tgFirstName()) ?? '') || 'Игрок'
export const chatNow = (): string | null => (TEST ? TEST_CHAT : chatInstance())

const meOf = (f: FriendsData): Me | null => (f.on === true && f.device && f.secret ? { device: f.device, secret: f.secret } : null)
const upd = (p: Partial<FriendsData>, notify = true): FriendsData => {
  const f = { ...getFriends(), ...p }
  setFriends(f, notify)
  return f
}

/** На какое приглашение уже ответили в этом запуске. Та же ссылка приходит ещё раз, когда догрузился Telegram или страницу перезагрузили:
 *  второй раз о ней не спрашиваем. Открыли ссылку заново — спросим снова. */
const ANSWERED = 'mindloop.invite'
let answered = ''
function answeredBefore(code: string): boolean {
  if (answered === code) return true
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    return nav?.type === 'reload' && globalThis.sessionStorage.getItem(ANSWERED) === code
  } catch {
    return false
  }
}
/** Ответ дан: приглашение больше не ждёт. Друзей и чаты это не трогает. Пока отвечали, могла прийти другая ссылка — её оставляем. */
function closeInvite(code: string): void {
  answered = code
  try { globalThis.sessionStorage.setItem(ANSWERED, code) } catch { /* без памяти вкладки просто спросим ещё раз */ }
  if (getFriends().pending === code) upd({ pending: '' })
}

/** Код приглашения из ссылки, по которой открыли игру. Только запоминаем: принимает его человек кнопкой «Добавить». */
export function captureInvite(): void {
  const code = inviteFromParam(startParam())
  const f = getFriends()
  if (!code || code === f.invite || code === f.pending || answeredBefore(code)) return
  upd({ pending: code })
}

/** Приглашение, которое ждёт ответа. Своя же ссылка — не приглашение. */
export function pendingInvite(): string {
  const f = getFriends()
  return f.pending === f.invite ? '' : f.pending
}

/** «Не сейчас» и «Пропустить»: ничего не уходит в сеть, уже включённые друзья и чаты остаются как были. */
export const skipInvite = (code: string): void => closeInvite(code)

/** ok — теперь друзья (или уже были); gone — ссылка не действует; self — своя; full — список полон; fail — не получилось, можно повторить. */
export type InviteAnswer = 'ok' | 'gone' | 'self' | 'full' | 'fail'
let accepting: { code: string; p: Promise<InviteAnswer> } | null = null
/** «Добавить» — единственное место, где приглашение принимается, и только показанное. Второе нажатие ждёт тот же ответ. */
export function acceptInvite(code: string, showInChat = false): Promise<InviteAnswer> {
  if (accepting?.code === code) return accepting.p
  const mine = { code, p: accept(code, showInChat).finally(() => { if (accepting === mine) accepting = null }) }
  accepting = mine
  return mine.p
}
async function accept(code: string, showInChat: boolean): Promise<InviteAnswer> {
  if (getFriends().on !== true && !(await enableFriends(showInChat))) return 'fail'
  const c = await client()
  for (let i = 0; i < 2; i++) {
    if (!getFriends().invite) await sync() // ещё не зарегистрированы на сервере
    const me = meOf(getFriends())
    if (!c || !me || !getFriends().invite) return 'fail'
    if (code === getFriends().invite) { closeInvite(code); return 'self' }
    const r = await c.accept(me, code)
    const st = r.ok ? r.data?.status : ''
    if (r.ok && (st === 'ok' || st === 'already')) {
      last = null
      upd({ notice: `${st === 'ok' ? 'Новый друг' : 'Вы уже друзья'}: ${r.data.name ?? 'друг'}` }, false)
      closeInvite(code)
      return 'ok'
    }
    if (st === 'too_many') return 'full' // приглашение ждёт: место может освободиться
    if (st === 'no_code' || st === 'self') { closeInvite(code); return st === 'self' ? 'self' : 'gone' }
    if (st !== 'forbidden') return 'fail'
    if (await forgetIfRevoked()) return 'fail' // удалился на другом устройстве: включить снова можно только своей кнопкой
    upd({ invite: '' }, false) // сервер нас не знает: регистрируемся заново и пробуем ещё раз
  }
  return 'fail'
}

/** Личность, которая лежит в облаке Telegram. */
function parseMe(raw: string | null): { device: string; secret: string; name: string } | null {
  try {
    const x = JSON.parse(raw || 'null') as { device?: unknown; secret?: unknown; name?: unknown } | null
    if (!x || typeof x.device !== 'string' || !/^[0-9a-f-]{36}$/.test(x.device) || typeof x.secret !== 'string' || x.secret.length < 16) return null
    return { device: x.device, secret: x.secret, name: (typeof x.name === 'string' && cleanName(x.name)) || defaultName() }
  } catch { return null }
}

/** Сервер нас не знает. Если личность стёрта и в облаке Telegram, игрок сам удалил себя на другом устройстве:
 *  выключаем друзей и здесь, а не заводим его заново. Нет облака или связи с ним — не знаем, ничего не меняем. */
async function forgetIfRevoked(): Promise<boolean> {
  const c = await cloudRead(CLOUD_KEY)
  joined.clear()
  if (!c.ok) return false
  const now = parseMe(c.value)
  if (now) { // удалил себя и включил снова на другом устройстве: переходим на новую личность, старую не воскрешаем
    if (now.device !== getFriends().device) upd({ ...now, invite: '', sent: [] }, false)
    return false
  }
  if (c.value) return false
  last = null
  upd({ ...emptyFriends(), on: false, pending: getFriends().pending })
  return true
}

/** Чаты, про которые сервер уже подтвердил, что результат там виден. */
const joined = new Set<string>()
export type ChatState = 'off' | 'wait' | 'on'
export const chatState = (chat: string): ChatState => (!getFriends().chats.includes(chat) ? 'off' : joined.has(chat) ? 'on' : 'wait')
async function sendChat(c: Client, me: Me, chat: string): Promise<void> {
  const r = await c.chatJoin(me, chat)
  if (r.ok && r.data === 'ok') joined.add(chat)
}

let syncing: Promise<NetFail | null> | null = null
/** Привести сервер в порядок: регистрация, чат, неотправленные результаты. Безопасно вызывать часто. Приглашений не принимает. */
export function sync(): Promise<NetFail | null> {
  syncing ??= run().finally(() => { syncing = null })
  return syncing
}

/** Возвращает `offline` или `timeout`, если связи нет: дальше не стучимся, иначе ожидание складывалось бы из всех запросов. */
const lost = (r: NetResult<unknown>): NetFail | null => (!r.ok && (r.error === 'offline' || r.error === 'timeout') ? r.error : null)
async function run(): Promise<NetFail | null> {
  const c = await client()
  let f = getFriends()
  let me = meOf(f)
  if (!c || !me) return null
  if (!f.invite) {
    const r = await c.register(me, f.name || defaultName())
    if (!r.ok) return lost(r)
    if (r.data.status === 'forbidden') { // чужой секрет на этом номере: заводим нового игрока
      me = { device: newId(), secret: randomHex(16) }
      f = upd({ device: me.device, secret: me.secret, invite: '' }, false)
      saveCloud()
      return run()
    }
    if (r.data.status !== 'ok' || !r.data.invite) return null
    f = upd({ invite: r.data.invite, name: r.data.name ?? f.name }, false)
  }
  if (getFriends().nameDue && await sendName(c, me)) saveCloud()
  const chat = chatNow()
  if (chat && f.chats.includes(chat) && !joined.has(chat)) await sendChat(c, me, chat) // только чат, где человек сам разрешил
  const date = today()
  const save = getSave()
  for (const d of unsentDays(save.days, getFriends().sent, date, addDays(date, -1), getFriends().since)) {
    const share = sharePercent(d)
    if (share === null) continue
    const streak = streakInfo(Object.keys(save.days), d.date, save.shields).current
    const r = await c.submit(me, d.date, squaresCode(d), share, streak)
    if (lost(r)) return lost(r)
    if (r.ok && (r.data === 'ok' || r.data === 'exists' || r.data === 'bad_day' || r.data === 'bad_data')) upd({ sent: [...getFriends().sent, d.date].slice(-14) }, false)
  }
  upd({}) // перерисовать
  return null
}

function saveCloud(): void {
  const f = getFriends()
  if (f.device && f.secret) cloudSet(CLOUD_KEY, JSON.stringify({ device: f.device, secret: f.secret, name: f.name }))
}

/** false — облако Telegram не ответило, ничего не включили.
 *  «Включить»: личность из облака Telegram (тот же игрок на телефоне и компьютере) или новая; потом регистрация и отправка. */
export async function enableFriends(showInChat = false, auto = false): Promise<boolean> {
  let f = getFriends()
  if (!f.device || !f.secret) {
    const c = await cloudRead(CLOUD_KEY)
    if (!c.ok && hasCloud()) return false // облако молчит: новая личность затёрла бы прежнюю вместе с друзьями
    if (auto && getFriends().on !== null) return true // пока облако отвечало, игрок сам решил
    f = upd({ ...(parseMe(c.ok ? c.value : null) ?? { device: newId(), secret: randomHex(16), name: defaultName() }), invite: '' }, false)
  }
  const chat = showInChat ? chatNow() : null
  upd({ on: true, since: f.since || today(), ...(chat ? { chats: [...new Set([...f.chats, chat])] } : {}) })
  saveCloud()
  await sync()
  return true
}

export function declineFriends(): void {
  upd({ on: false })
}

/** В Telegram: если друзья уже включены на другом устройстве (личность лежит в облаке), включаем и здесь без вопросов. */
export async function adoptFromCloud(): Promise<void> {
  if (getFriends().on !== null || TEST) return
  const raw = await cloudGet(CLOUD_KEY)
  if (!raw || getFriends().on !== null) return // пока облако отвечало, игрок сам нажал «Включить» или «Не сейчас»
  await enableFriends(false, true)
}

export type LoadResult = NetResult<FriendsToday>
let last: { t: number; r: LoadResult } | null = null
/** Список «Друзья сегодня». Запоминает «сыграли N из M» для главного экрана. */
export async function loadFriends(force = true): Promise<LoadResult> {
  if (!force && last && Date.now() - last.t < 20_000 && last.r.ok) return last.r
  const c = await client()
  const me = meOf(getFriends())
  if (!c || !me) return { ok: false, error: 'offline' }
  const gone = await sync()
  if (gone) return { ok: false, error: gone }
  const r = await c.friends(me)
  if (r.ok) {
    upd({ cache: { day: r.data.day, ...playedCount(r.data.rows) }, invite: r.data.invite || getFriends().invite }, false)
    last = { t: Date.now(), r }
  } else if (r.error === 'denied') {
    if (!(await forgetIfRevoked())) upd({ invite: '' }, false) // сервер не знает нас: при следующей синхронизации зарегистрируемся заново
  }
  return r
}

export function clearNotice(): void {
  if (getFriends().notice) upd({ notice: '' })
}

/** Отправить имя на сервер (он может заменить плохое). Не дошло — остаётся в очереди, дошлёт `sync`. */
async function sendName(c: Client, me: Me): Promise<boolean> {
  const name = getFriends().name
  const r = await c.register(me, name)
  if (!r.ok || r.data.status !== 'ok') return false
  if (getFriends().name !== name) return false // пока отправляли, имя сменили ещё раз
  setNameDue(false, r.data.name)
  return true
}
function setNameDue(due: boolean, name = getFriends().name): void {
  const { nameDue: _d, ...f } = getFriends()
  void _d
  setFriends({ ...f, name, ...(due ? { nameDue: true as const } : {}) }, false)
}

/** Сменить имя. false — связи нет: у себя имя уже новое, друзья увидят его, когда она появится. */
export async function renameMe(name: string): Promise<boolean> {
  setNameDue(true, cleanName(name).slice(0, NAME_MAX) || defaultName())
  const c = await client()
  const me = meOf(getFriends())
  const ok = !!c && !!me && (await sendName(c, me))
  upd({})
  saveCloud()
  return ok
}

/** Показывать результат в чате, из которого открыта игра. Уходит на сервер сразу или при следующей связи. */
export async function joinChat(): Promise<void> {
  const chat = chatNow()
  if (!chat) return
  upd({ chats: [...new Set([...getFriends().chats, chat])] })
  await sync()
}

/** Выйти из одного чата: участники больше не видят результат. Без связи не получится — тогда false. */
export async function leaveChat(chat: string): Promise<boolean> {
  const c = await client()
  const me = meOf(getFriends())
  if (!c || !me) return false
  const r = await c.chatLeave(me, chat)
  if (!r.ok || r.data !== 'ok') return false
  last = null
  joined.delete(chat)
  upd({ chats: getFriends().chats.filter((x) => x !== chat) })
  return true
}

/** Убрать одного друга: перестаёте видеть друг друга оба. */
export async function removeFriend(ref: string): Promise<boolean> {
  const c = await client()
  const me = meOf(getFriends())
  if (!c || !me) return false
  const r = await c.unfriend(me, ref)
  last = null
  return r.ok && (r.data === 'ok' || r.data === 'no_friend')
}

/** Удалить себя с сервера (имя, результаты, связи). Только после «ок» сервера стираем личность здесь. */
export async function deleteMe(): Promise<boolean> {
  const c = await client()
  const me = meOf(getFriends())
  if (!c || !me) return false
  const r = await c.deleteMe(me)
  if (!r.ok || (r.data !== 'ok' && r.data !== 'forbidden')) return false
  cloudSet(CLOUD_KEY, '')
  last = null
  joined.clear()
  upd({ ...emptyFriends(), on: false })
  return true
}
