// Связь с сервером друзей: вызовы функций Supabase через fetch (REST `/rest/v1/rpc/…`) без сторонних пакетов.
// Любая ошибка (нет сети, таймаут, ответ не 2xx, мусор в ответе) возвращается значением, а не выбрасывается:
// игра без сети работает как раньше, друзья пишут «нет связи».
// Публичный ключ — тот, что положено держать в коде (проект Supabase общий с другой игрой; наши объекты — только mindloop_*).

export const DB = {
  url: 'https://kpeulpgrojmcxqizgdhy.supabase.co',
  key: 'sb_publishable_TA0mZa_ikApfY4lGoNsqRQ_muU7s3_l',
}

export type NetFail = 'offline' | 'timeout' | 'http' | 'bad' | 'denied'
export type NetResult<T> = { ok: true; data: T } | { ok: false; error: NetFail }
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>

export interface NetConfig {
  url: string
  key: string
  timeoutMs?: number
  fetch?: FetchLike
}

export const TIMEOUT_MS = 8000

/** Один вызов функции базы. */
export async function rpc<T>(cfg: NetConfig, fn: string, body: Record<string, unknown>): Promise<NetResult<T>> {
  const f: FetchLike = cfg.fetch ?? ((u, i) => globalThis.fetch(u, i))
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), cfg.timeoutMs ?? TIMEOUT_MS)
  try {
    const headers: Record<string, string> = { apikey: cfg.key, 'Content-Type': 'application/json' }
    if (cfg.key.startsWith('eyJ')) headers.Authorization = `Bearer ${cfg.key}`
    const r = await f(`${cfg.url.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(body), signal: ctl.signal })
    if (!r.ok) return { ok: false, error: 'http' }
    const text = await r.text()
    try {
      return { ok: true, data: (text ? JSON.parse(text) : null) as T }
    } catch {
      return { ok: false, error: 'bad' }
    }
  } catch (e) {
    return { ok: false, error: ctl.signal.aborted || (e instanceof DOMException && e.name === 'AbortError') ? 'timeout' : 'offline' }
  } finally {
    clearTimeout(timer)
  }
}

export interface Me { device: string; secret: string }
export interface FriendRow { name: string; squares: string | null; share: number | null; streak: number; played: boolean; me: boolean; /** Метка друга по приглашению (по ней можно убрать из друзей). Нет метки — виден только из общего чата. */ ref: string }
export interface FriendsToday { status: 'ok'; day: string; invite: string; rows: FriendRow[] }
export type Status = { status: string }

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** Разбор ответа «друзья сегодня»: чужой или кривой ответ — null, а не падение экрана. */
export function parseFriends(x: unknown): FriendsToday | null {
  if (!isObj(x) || x.status !== 'ok' || typeof x.day !== 'string' || !Array.isArray(x.rows)) return null
  const rows: FriendRow[] = []
  for (const r of x.rows) {
    if (!isObj(r) || typeof r.name !== 'string') continue
    rows.push({
      name: r.name.slice(0, 24),
      squares: typeof r.squares === 'string' && /^[gyrn]{3}$/.test(r.squares) ? r.squares : null,
      share: typeof r.share === 'number' ? Math.max(0, Math.min(100, Math.round(r.share))) : null,
      streak: typeof r.streak === 'number' ? Math.max(0, Math.round(r.streak)) : 0,
      played: r.played === true,
      me: r.me === true,
      ref: typeof r.ref === 'string' && /^[0-9a-f]{16}$/.test(r.ref) ? r.ref : '',
    })
  }
  return { status: 'ok', day: x.day, invite: typeof x.invite === 'string' ? x.invite : '', rows }
}

/** Порядок в списке: ты первым, потом сыгравшие по проценту (при равенстве — по имени), потом «ещё не играл». */
export function sortRows(rows: FriendRow[]): FriendRow[] {
  const rank = (r: FriendRow) => (r.me ? 0 : r.played ? 1 : 2)
  return [...rows].sort((a, b) => rank(a) - rank(b) || (b.share ?? -1) - (a.share ?? -1) || a.name.localeCompare(b.name, 'ru'))
}

/** Сколько друзей сыграли сегодня из скольких. Себя не считаем. */
export function playedCount(rows: FriendRow[]): { played: number; total: number } {
  const others = rows.filter((r) => !r.me)
  return { played: others.filter((r) => r.played).length, total: others.length }
}

export interface Client {
  register(me: Me, name: string): Promise<NetResult<{ status: string; name?: string; invite?: string }>>
  submit(me: Me, day: string, squares: string, share: number, streak: number): Promise<NetResult<string>>
  chatJoin(me: Me, chat: string): Promise<NetResult<string>>
  chatLeave(me: Me, chat: string): Promise<NetResult<string>>
  unfriend(me: Me, ref: string): Promise<NetResult<string>>
  accept(me: Me, code: string): Promise<NetResult<{ status: string; name?: string }>>
  friends(me: Me): Promise<NetResult<FriendsToday>>
  deleteMe(me: Me): Promise<NetResult<string>>
  /** Безымянный счётчик: плюс один. */
  count(event: string, source: string): Promise<NetResult<string>>
  report(kind: 'note' | 'error', version: string, screen: string, platform: string, body: string): Promise<NetResult<string>>
}

export function createClient(cfg: NetConfig): Client {
  const call = <T>(fn: string, body: Record<string, unknown>) => rpc<T>(cfg, fn, body)
  return {
    register: (me, name) => call('mindloop_register', { p_device: me.device, p_secret: me.secret, p_name: name }),
    submit: (me, day, squares, share, streak) => call('mindloop_submit', { p_device: me.device, p_secret: me.secret, p_day: day, p_squares: squares, p_share: share, p_streak: streak }),
    chatJoin: (me, chat) => call('mindloop_chat_join', { p_device: me.device, p_secret: me.secret, p_chat: chat }),
    chatLeave: (me, chat) => call('mindloop_chat_leave', { p_device: me.device, p_secret: me.secret, p_chat: chat }),
    unfriend: (me, ref) => call('mindloop_unfriend', { p_device: me.device, p_secret: me.secret, p_ref: ref }),
    accept: (me, code) => call('mindloop_accept_invite', { p_device: me.device, p_secret: me.secret, p_code: code }),
    friends: async (me) => {
      const r = await call<unknown>('mindloop_friends_today', { p_device: me.device, p_secret: me.secret })
      if (!r.ok) return r
      const f = parseFriends(r.data)
      return f ? { ok: true, data: f } : { ok: false, error: isObj(r.data) && r.data.status === 'forbidden' ? 'denied' : 'bad' }
    },
    deleteMe: (me) => call('mindloop_delete_me', { p_device: me.device, p_secret: me.secret }),
    count: (event, source) => call('mindloop_count', { p_event: event, p_source: source }),
    report: (kind, version, screen, platform, body) => call('mindloop_report', { p_kind: kind, p_version: version, p_screen: screen, p_platform: platform, p_body: body }),
  }
}

/** Ответ базы «нет такого игрока / чужой секрет». */
export const isForbidden = (s: string | undefined): boolean => s === 'forbidden'
