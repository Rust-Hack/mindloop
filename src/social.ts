// Друзья: что делает игра, когда человек согласился. Личность, регистрация, отправка результата, чат, приглашение.
// Всё, что идёт в сеть, не мешает игре: ошибка сети — просто «нет связи», повторим при следующем входе.
import { CONFIG } from './config'
import { addDays } from './lib/dates'
import { NAME_MAX, cleanName, emptyFriends, inviteLink, sharePercent, squaresCode, unsentDays, type FriendsData } from './lib/friends'
import { createClient, DB, type Client, type FriendsToday, type Me, type NetResult } from './net'
import { streakInfo } from './lib/score'
import { NET_MODE, TEST, TEST_CHAT, TEST_FRIENDS, TEST_OFFLINE, TEST_TGNAME, getFriends, getSave, setFriends, today } from './state'
import { chatInstance, cloudGet, cloudSet, inviteFromParam, startParam, tgFirstName } from './telegram'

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

export const defaultName = (): string => cleanName((TEST ? TEST_TGNAME : tgFirstName()) ?? '') || 'Игрок'
export const chatNow = (): string | null => (TEST ? TEST_CHAT : chatInstance())

const meOf = (f: FriendsData): Me | null => (f.on === true && f.device && f.secret ? { device: f.device, secret: f.secret } : null)
const upd = (p: Partial<FriendsData>, notify = true): FriendsData => {
  const f = { ...getFriends(), ...p }
  setFriends(f, notify)
  return f
}

/** Ссылка на игру для чата: с моим кодом приглашения, если друзья включены. */
export function shareLink(): string {
  const f = getFriends()
  return f.on === true && f.invite ? inviteLink(f.invite) : CONFIG.tgAppLink || CONFIG.link
}

/** Код приглашения из ссылки, по которой открыли игру. Ждёт согласия, если оно ещё не дано. */
export function captureInvite(): void {
  const code = inviteFromParam(startParam())
  const f = getFriends()
  if (!code || code === f.invite || code === f.pending) return
  upd({ pending: code })
}

export function hasPendingInvite(): boolean {
  return getFriends().pending !== ''
}

let syncing: Promise<void> | null = null
/** Привести сервер в порядок: регистрация, чат, приглашение, неотправленные результаты. Безопасно вызывать часто. */
export function sync(): Promise<void> {
  syncing ??= run().finally(() => { syncing = null })
  return syncing
}

async function run(): Promise<void> {
  const c = await client()
  let f = getFriends()
  let me = meOf(f)
  if (!c || !me) return
  if (!f.invite) {
    const r = await c.register(me, f.name || defaultName())
    if (!r.ok) return
    if (r.data.status === 'forbidden') { // чужой секрет на этом номере: заводим нового игрока
      me = { device: crypto.randomUUID(), secret: randomHex(16) }
      f = upd({ device: me.device, secret: me.secret, invite: '' }, false)
      saveCloud()
      return void (await run())
    }
    if (r.data.status !== 'ok' || !r.data.invite) return
    f = upd({ invite: r.data.invite, name: r.data.name ?? f.name }, false)
  }
  const chat = chatNow()
  if (chat && f.chats.includes(chat)) await c.chatJoin(me, chat) // только чат, где человек сам разрешил
  if (f.pending) {
    const r = await c.accept(me, f.pending)
    if (r.ok) {
      const st = r.data.status
      if (st === 'ok' || st === 'already') upd({ pending: '', notice: `Новый друг: ${r.data.name ?? "друг"}` }, false)
      else if (st !== 'too_fast') upd({ pending: '' }, false)
    }
  }
  const date = today()
  const save = getSave()
  for (const d of unsentDays(save.days, getFriends().sent, date, addDays(date, -1), getFriends().since)) {
    const share = sharePercent(d)
    if (share === null) continue
    const streak = streakInfo(Object.keys(save.days), d.date).current
    const r = await c.submit(me, d.date, squaresCode(d), share, streak)
    if (r.ok && (r.data === 'ok' || r.data === 'exists' || r.data === 'bad_day' || r.data === 'bad_data')) upd({ sent: [...getFriends().sent, d.date].slice(-14) }, false)
  }
  upd({}) // перерисовать
}

function saveCloud(): void {
  const f = getFriends()
  if (f.device && f.secret) cloudSet(CLOUD_KEY, JSON.stringify({ device: f.device, secret: f.secret, name: f.name }))
}

/** «Включить»: личность из облака Telegram (тот же игрок на телефоне и компьютере) или новая; потом регистрация и отправка. */
export async function enableFriends(showInChat = false): Promise<void> {
  let f = getFriends()
  if (!f.device || !f.secret) {
    let cloud: { device?: unknown; secret?: unknown; name?: unknown } | null = null
    try { cloud = JSON.parse((await cloudGet(CLOUD_KEY)) ?? 'null') } catch { cloud = null }
    const okCloud = cloud && typeof cloud.device === 'string' && /^[0-9a-f-]{36}$/.test(cloud.device) && typeof cloud.secret === 'string' && cloud.secret.length >= 16
    f = upd({
      device: okCloud ? (cloud!.device as string) : crypto.randomUUID(),
      secret: okCloud ? (cloud!.secret as string) : randomHex(16),
      name: (okCloud && typeof cloud!.name === 'string' && cleanName(cloud!.name)) || defaultName(),
      invite: '',
    }, false)
  }
  const chat = showInChat ? chatNow() : null
  upd({ on: true, since: f.since || today(), ...(chat ? { chats: [...new Set([...f.chats, chat])] } : {}) })
  saveCloud()
  await sync()
}

export function declineFriends(): void {
  upd({ on: false, pending: '' }) // отказ снимает и приглашение; по ссылке его можно открыть снова
}

/** В Telegram: если друзья уже включены на другом устройстве (личность лежит в облаке), включаем и здесь без вопросов. */
export async function adoptFromCloud(): Promise<void> {
  if (getFriends().on !== null || TEST) return
  const raw = await cloudGet(CLOUD_KEY)
  if (!raw) return
  await enableFriends()
}

export type LoadResult = NetResult<FriendsToday>
let last: { t: number; r: LoadResult } | null = null
/** Список «Друзья сегодня». Запоминает «сыграли N из M» для главного экрана. */
export async function loadFriends(force = true): Promise<LoadResult> {
  if (!force && last && Date.now() - last.t < 20_000 && last.r.ok) return last.r
  const c = await client()
  const me = meOf(getFriends())
  if (!c || !me) return { ok: false, error: 'offline' }
  await sync()
  const r = await c.friends(me)
  if (r.ok) {
    const played = r.data.rows.filter((x) => x.played).length
    upd({ cache: { day: r.data.day, played, total: r.data.rows.length }, invite: r.data.invite || getFriends().invite }, false)
    last = { t: Date.now(), r }
  } else if (r.error === 'denied') {
    upd({ invite: '' }, false) // сервер не знает нас: при следующей синхронизации зарегистрируемся заново
  }
  return r
}

export function clearNotice(): void {
  if (getFriends().notice) upd({ notice: '' })
}

/** Имя: чистим и отправляем на сервер. Возвращает итоговое имя (сервер мог заменить плохое). */
export async function renameMe(name: string): Promise<string> {
  const nm = cleanName(name).slice(0, NAME_MAX) || defaultName()
  upd({ name: nm, invite: getFriends().invite }, false)
  const c = await client()
  const me = meOf(getFriends())
  if (c && me) {
    const r = await c.register(me, nm)
    if (r.ok && r.data.status === 'ok' && r.data.name) upd({ name: r.data.name })
  }
  upd({})
  saveCloud()
  return getFriends().name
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
  upd({ ...emptyFriends(), on: false })
  return true
}
