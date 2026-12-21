import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient, type FetchLike, type Me } from '../src/net.ts'

// Настоящий клиент игры против настоящего supabase/mindloop.sql: Postgres в памяти, вызовы от роли anon, как из сети.
// Ловит то, чего не видят поддельный сервер и самопроверка SQL по отдельности: имена параметров, вид ответа, закрытые права.
let db: PGlite
const lit = (v: unknown): string => (v === null || v === undefined ? 'null' : `'${String(v).replaceAll("'", "''")}'`)
const asAnon = async (sql: string): Promise<unknown> => {
  await db.exec('set role anon')
  try { return (await db.query<{ r: unknown }>(sql)).rows[0]?.r } finally { await db.exec('reset role') }
}
const fetchDb: FetchLike = async (url, init) => {
  const fn = url.split('/rest/v1/rpc/')[1] ?? ''
  const args = Object.entries(JSON.parse(String(init.body)) as Record<string, unknown>).map(([k, v]) => `${k} => ${lit(v)}`).join(', ')
  try {
    return new Response(JSON.stringify(await asAnon(`select public.${fn}(${args}) as r`)), { status: 200 })
  } catch (e) {
    return new Response(String(e), { status: 400 })
  }
}
const net = createClient({ url: 'https://example.test', key: 'k', fetch: fetchDb })
const player = (): Me => ({ device: crypto.randomUUID(), secret: crypto.randomUUID().replaceAll('-', '') })

beforeAll(async () => {
  db = new PGlite()
  await db.exec('create role anon nologin; create role authenticated nologin;')
  await db.exec(readFileSync(join(import.meta.dirname, '..', 'supabase', 'mindloop.sql'), 'utf8'))
}, 30_000)
afterAll(() => db.close())

const today = async (me: Me): Promise<string> => { const r = await net.friends(me); if (!r.ok) throw new Error(r.error); return r.data.day }
const names = async (me: Me): Promise<string[]> => { const r = await net.friends(me); return r.ok ? r.data.rows.map((x) => x.name) : [r.error] }

describe('игра и база друзей вместе', () => {
  it('имя, приглашение, результат дня, список у обоих, убрать друга, удалить себя', async () => {
    const [a, b] = [player(), player()]
    const ra = await net.register(a, "Аня О'Нил")
    expect(ra).toMatchObject({ ok: true, data: { status: 'ok', name: 'Аня ОНил' } })
    const code = ra.ok ? (ra.data.invite ?? '') : ''
    expect(code).toMatch(/^[0-9a-f]{10}$/)
    expect(await net.register(b, 'Боря')).toMatchObject({ ok: true, data: { status: 'ok' } })
    expect(await net.accept(b, code)).toEqual({ ok: true, data: { status: 'ok', name: 'Аня ОНил' } })
    expect(await net.accept(b, code)).toMatchObject({ ok: true, data: { status: 'already' } })

    const day = await today(a)
    expect(await net.submit(a, day, 'gyr', 67, 3)).toEqual({ ok: true, data: 'ok' })
    expect(await net.submit(a, day, 'ggg', 100, 3)).toEqual({ ok: true, data: 'exists' })
    const list = await net.friends(b)
    expect(list.ok && list.data.rows).toEqual([
      { name: 'Боря', squares: null, share: null, streak: 0, played: false, me: true, ref: '' },
      { name: 'Аня ОНил', squares: 'gyr', share: 67, streak: 3, played: true, me: false, ref: expect.stringMatching(/^[0-9a-f]{16}$/) },
    ])

    const ref = list.ok ? (list.data.rows[1]?.ref ?? '') : ''
    expect(await net.unfriend(b, ref)).toEqual({ ok: true, data: 'ok' })
    expect([await names(a), await names(b)]).toEqual([['Аня ОНил'], ['Боря']])
    expect(await net.deleteMe(a)).toEqual({ ok: true, data: 'ok' })
    expect(await net.friends(a)).toEqual({ ok: false, error: 'denied' })
  })

  it('общий чат: видны, пока оба в нём; из чата можно выйти', async () => {
    const [a, b] = [player(), player()]
    await net.register(a, 'Вера')
    await net.register(b, 'Дима')
    for (const x of [a, b]) expect(await net.chatJoin(x, '-1234567890')).toEqual({ ok: true, data: 'ok' })
    expect(await names(a)).toEqual(['Вера', 'Дима'])
    expect(await net.chatLeave(b, '-1234567890')).toEqual({ ok: true, data: 'ok' })
    expect(await names(a)).toEqual(['Вера'])
  })

  it('чужой секрет не подходит, таблицы и служебные функции из сети закрыты', async () => {
    const a = player()
    await net.register(a, 'Оля')
    const thief: Me = { device: a.device, secret: player().secret }
    expect(await net.friends(thief)).toEqual({ ok: false, error: 'denied' })
    expect(await net.register(thief, 'Взлом')).toMatchObject({ ok: true, data: { status: 'forbidden' } })
    expect(await net.deleteMe(thief)).toEqual({ ok: true, data: 'forbidden' })
    await expect(asAnon('select name as r from public.mindloop_players')).rejects.toThrow(/permission denied/)
    await expect(asAnon('select public.mindloop_cleanup() as r')).rejects.toThrow(/permission denied/)
  })
})
