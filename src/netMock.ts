// Поддельный сервер для проверок: `?test=1&net=mock`. Те же функции, что в supabase/mindloop.sql, но в памяти страницы.
// Состояние лежит в localStorage под своим ключом (не в `mindloop.v1`): второе окно того же браузера видит тех же игроков,
// поэтому можно проверить приглашение по ссылке. К настоящей базе не ходит никогда.
import type { FetchLike } from './net'
import { today } from './state'

interface MPlayer { secret: string; name: string; invite: string }
interface MResult { day: string; squares: string; share: number; streak: number }
interface MState { players: Record<string, MPlayer>; results: Record<string, MResult[]>; friends: [string, string][]; chats: Record<string, string[]>; calls: number }

const KEY = 'mindloop.mock'
let memory: MState | null = null
export const mockControl = { offline: false, delayMs: 0, log: [] as string[] }

const empty = (): MState => ({ players: {}, results: {}, friends: [], chats: {}, calls: 0 })
function load(): MState {
  try {
    const raw = globalThis.localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as MState
  } catch { /* память */ }
  return (memory ??= empty())
}
function save(s: MState): void {
  memory = s
  try { globalThis.localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* память */ }
}
export function mockReset(): void { save(empty()) }

/** Друзья «из чата»: пара настоящих-на-вид игроков, которые видны всем. */
export function mockSeed(n: number): void {
  const s = load()
  const base = [
    { id: 'seed-boris', name: 'Боря', squares: 'ggg', share: 100 },
    { id: 'seed-vera', name: 'Вера', squares: '', share: -1 },
    { id: 'seed-dima', name: 'Дима', squares: 'gyy', share: 72 },
    { id: 'seed-olya', name: 'Оля', squares: 'yrr', share: 44 },
  ].slice(0, n)
  for (const b of base) {
    s.players[b.id] = { secret: 'seed', name: b.name, invite: b.id.replace(/\W/g, '').padEnd(10, '0').slice(0, 10) }
    s.results[b.id] = b.share >= 0 ? [{ day: today(), squares: b.squares, share: b.share, streak: 3 }] : []
    s.chats['seed'] = [...new Set([...(s.chats['seed'] ?? []), b.id])]
  }
  save(s)
}

/** Метка пары «я → друг»: у каждого своя, номер игрока по ней не узнать (на сервере — sha256). */
function refOf(me: string, other: string): string {
  let h = 0xcbf29ce484222325n
  for (const c of `${me}:${other}`) h = BigInt.asUintN(64, (h ^ BigInt(c.codePointAt(0) as number)) * 0x100000001b3n)
  return h.toString(16).padStart(16, '0')
}

const cleanName = (p: unknown): string => {
  const n = String(p ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24)
  return n || 'Игрок'
}

function handle(fn: string, b: Record<string, unknown>): unknown {
  const s = load()
  s.calls++
  const id = String(b.p_device ?? '')
  const me = s.players[id]
  const auth = (): string | null => (!me || me.secret !== b.p_secret ? 'forbidden' : null)
  const done = <T,>(x: T): T => { save(s); return x }
  if (fn === 'mindloop_register') {
    if (String(b.p_secret ?? '').length < 16) return { status: 'bad_secret' }
    if (!me) s.players[id] = { secret: String(b.p_secret), name: cleanName(b.p_name), invite: Math.random().toString(16).slice(2, 12).padEnd(10, '0') }
    else if (me.secret !== b.p_secret) return { status: 'forbidden' }
    else me.name = cleanName(b.p_name)
    const p = s.players[id] as MPlayer
    return done({ status: 'ok', name: p.name, invite: p.invite })
  }
  if (fn === 'mindloop_report' || fn === 'mindloop_count') return 'ok'
  const bad = auth()
  if (bad) return fn === 'mindloop_friends_today' || fn === 'mindloop_accept_invite' ? { status: bad } : bad
  if (fn === 'mindloop_submit') {
    const day = String(b.p_day)
    const list = (s.results[id] ??= [])
    if (list.some((r) => r.day === day)) return 'exists'
    if (!/^[gyrn]{3}$/.test(String(b.p_squares))) return 'bad_data'
    list.push({ day, squares: String(b.p_squares), share: Number(b.p_share), streak: Number(b.p_streak) })
    return done('ok')
  }
  if (fn === 'mindloop_chat_join') {
    const c = String(b.p_chat ?? '')
    if (!/^[0-9A-Za-z_-]{1,64}$/.test(c)) return 'bad_chat'
    s.chats[c] = [...new Set([...(s.chats[c] ?? []), id])]
    return done('ok')
  }
  if (fn === 'mindloop_chat_leave') {
    const c = String(b.p_chat ?? '')
    if (s.chats[c]) s.chats[c] = (s.chats[c] ?? []).filter((m) => m !== id)
    return done('ok')
  }
  if (fn === 'mindloop_unfriend') {
    const o = s.friends.find(([x, y]) => x === id && refOf(id, y) === b.p_ref)?.[1]
    if (!o) return 'no_friend'
    s.friends = s.friends.filter(([x, y]) => !(x === id && y === o) && !(x === o && y === id))
    return done('ok')
  }
  if (fn === 'mindloop_accept_invite') {
    const o = Object.entries(s.players).find(([, p]) => p.invite === b.p_code)
    if (!o) return { status: 'no_code' }
    if (o[0] === id) return { status: 'self' }
    if (s.friends.some(([x, y]) => x === id && y === o[0])) return { status: 'already', name: o[1].name }
    s.friends.push([id, o[0]], [o[0], id])
    return done({ status: 'ok', name: o[1].name })
  }
  if (fn === 'mindloop_friends_today') {
    const t = today()
    const ids = new Set<string>([id, ...s.friends.filter(([x]) => x === id).map(([, y]) => y)])
    for (const members of Object.values(s.chats)) if (members.includes(id)) members.forEach((m) => ids.add(m))
    const rows = [...ids].filter((k) => s.players[k]).map((k) => {
      const r = (s.results[k] ?? []).find((x) => x.day === t)
      return { name: (s.players[k] as MPlayer).name, squares: r?.squares ?? null, share: r?.share ?? null, streak: r?.streak ?? 0, played: !!r, me: k === id, ref: s.friends.some(([x, y]) => x === id && y === k) ? refOf(id, k) : null }
    })
    return { status: 'ok', day: t, invite: me ? me.invite : '', rows: rows.slice(0, 50) }
  }
  if (fn === 'mindloop_delete_me') {
    delete s.players[id]; delete s.results[id]
    s.friends = s.friends.filter(([x, y]) => x !== id && y !== id)
    for (const k of Object.keys(s.chats)) s.chats[k] = (s.chats[k] ?? []).filter((m) => m !== id)
    return done('ok')
  }
  return 'bad_fn'
}

export const mockFetch: FetchLike = async (url, init) => {
  if (mockControl.delayMs) await new Promise((r) => setTimeout(r, mockControl.delayMs))
  if (mockControl.offline) throw new TypeError('offline')
  const fn = url.split('/rpc/')[1] ?? ''
  mockControl.log.push(fn)
  const body = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>
  return new Response(JSON.stringify(handle(fn, body)), { status: 200 })
}
