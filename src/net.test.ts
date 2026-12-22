import { describe, expect, it } from 'vitest'
import { createClient, parseFriends, playedCount, rpc, sortRows, type FetchLike, type FriendRow } from './net'

const cfg = (fetch: FetchLike, timeoutMs = 50) => ({ url: 'https://example.test/', key: 'sb_publishable_x', fetch, timeoutMs })
const ok = (body: unknown): FetchLike => async () => new Response(JSON.stringify(body), { status: 200 })
const me = { device: 'd', secret: 's' }

describe('net: вызов функций базы', () => {
  it('успех: адрес /rest/v1/rpc/<функция>, ключ в заголовке, тело JSON', async () => {
    let seen: { url: string; init: RequestInit } | null = null
    const f: FetchLike = async (url, init) => { seen = { url, init }; return new Response('"ok"', { status: 200 }) }
    const r = await createClient(cfg(f)).submit(me, '2026-12-05', 'gyr', 67, 3)
    expect(r).toEqual({ ok: true, data: 'ok' })
    expect(seen!.url).toBe('https://example.test/rest/v1/rpc/mindloop_submit')
    expect((seen!.init.headers as Record<string, string>).apikey).toBe('sb_publishable_x')
    expect(JSON.parse(String(seen!.init.body))).toEqual({ p_device: 'd', p_secret: 's', p_day: '2026-12-05', p_squares: 'gyr', p_share: 67, p_streak: 3 })
  })

  it('ошибка сервера, нет сети, мусор в ответе — значением, не исключением', async () => {
    expect(await rpc(cfg(async () => new Response('x', { status: 500 })), 'f', {})).toEqual({ ok: false, error: 'http' })
    expect(await rpc(cfg(async () => { throw new TypeError('failed to fetch') }), 'f', {})).toEqual({ ok: false, error: 'offline' })
    expect(await rpc(cfg(async () => new Response('<html>', { status: 200 })), 'f', {})).toEqual({ ok: false, error: 'bad' })
  })

  it('таймаут: зависший запрос обрывается', async () => {
    const hang: FetchLike = (_u, init) => new Promise((_res, rej) => init.signal!.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))
    expect(await rpc(cfg(hang, 20), 'f', {})).toEqual({ ok: false, error: 'timeout' })
  })

  it('«друзья сегодня»: кривой ответ не роняет, forbidden понятен', async () => {
    expect(await createClient(cfg(ok({ status: 'ok' }))).friends(me)).toEqual({ ok: false, error: 'bad' })
    expect(await createClient(cfg(ok({ status: 'forbidden' }))).friends(me)).toEqual({ ok: false, error: 'denied' })
    const good = await createClient(cfg(ok({ status: 'ok', day: '2026-12-05', invite: 'abc', rows: [{ name: 'Аня', squares: 'ggg', share: 100, streak: 2, played: true, me: true }] }))).friends(me)
    expect(good.ok && good.data.rows[0]?.name).toBe('Аня')
  })

  it('разбор ответа чистит лишнее: плохие квадраты, проценты вне 0..100, длинные имена', () => {
    const p = parseFriends({ status: 'ok', day: 'd', invite: '', rows: [{ name: 'я'.repeat(40), squares: 'xx', share: 250, streak: -3, played: true }, 5, { nope: 1 }] })
    expect(p?.rows).toHaveLength(1)
    expect(p?.rows[0]).toMatchObject({ squares: null, share: 100, streak: 0, played: true, me: false })
    expect(p?.rows[0]?.name).toHaveLength(24)
  })
})

describe('порядок списка друзей', () => {
  const row = (name: string, share: number | null, me = false): FriendRow => ({ name, squares: share === null ? null : 'ggg', share, streak: 0, played: share !== null, me, ref: '' })
  it('ты первым, потом сыгравшие по проценту, потом «ещё не играл» по имени', () => {
    const r = sortRows([row('Вера', null), row('Боря', 60), row('Ты', 40, true), row('Дима', 90), row('Аня', null), row('Эля', 90)])
    expect(r.map((x) => x.name)).toEqual(['Ты', 'Дима', 'Эля', 'Боря', 'Аня', 'Вера'])
    expect(playedCount(r)).toEqual({ played: 3, total: 5 }) // себя не считаем
  })
})
