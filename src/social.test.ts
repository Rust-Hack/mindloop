import { beforeEach, describe, expect, it, vi } from 'vitest'

// Настоящие social.ts и state.ts, поддельный сервер netMock. У каждого «телефона» своё сохранение, сервер общий.
type Box = Storage & { full?: boolean }
const server = new Map<string, string>()
function phone(): Box {
  const m = new Map<string, string>()
  const at = (k: string) => (k === 'mindloop.mock' ? server : m)
  return {
    getItem: (k) => at(k).get(k) ?? null, setItem: (k, v) => void at(k).set(k, v), removeItem: (k) => void at(k).delete(k),
    clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size },
  }
}
/** Открыть игру на этом телефоне: `code` — пришли по ссылке, `type` — новое открытие или перезагрузка страницы. */
async function launch(box: Box, name: string, code = '', o: { type?: string; offline?: boolean; session?: Box } = {}) {
  vi.resetModules()
  vi.stubGlobal('localStorage', box)
  vi.stubGlobal('sessionStorage', o.session ?? phone())
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('location', { search: `?test=1&persist=1&date=2026-12-21&net=mock&tgname=${name}${o.offline ? '&offline=1' : ''}${code ? `&tgWebAppStartParam=f${code}` : ''}`, hash: '' })
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: o.type ?? 'navigate' }] as unknown as PerformanceEntryList)
  const st = await import('./state')
  const so = await import('./social')
  const mock = await import('./netMock')
  // то же, что main.tsx и App.tsx при входе
  so.captureInvite()
  if (st.getFriends().on === true) await so.sync()
  const calls = (fn: string) => mock.mockControl.log.filter((x) => x === fn).length
  return { st, so, net: mock.mockControl, accepts: () => calls('mindloop_accept_invite'), calls }
}
const links = (): number => (JSON.parse(server.get('mindloop.mock') ?? '{"friends":[]}') as { friends: unknown[] }).friends.length / 2
async function player(name: string) {
  const box = phone()
  const g = await launch(box, name)
  await g.so.enableFriends()
  return { box, code: g.st.getFriends().invite }
}

/** Облако Telegram понарошку с одной личностью; `ok: false` — не отвечает. */
const cloudOf = (o: { value: string; ok?: boolean }) => vi.stubGlobal('Telegram', { WebApp: { CloudStorage: {
  getItem: (_k: string, cb: (e: unknown, v?: string) => void) => (o.ok === false ? cb('ERR') : cb(null, o.value)),
  setItem: (_k: string, v: string) => { if (o.ok !== false) o.value = v },
} } })

describe('личность в облаке Telegram', () => {
  beforeEach(() => { server.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('удалил себя и включил снова на другом устройстве: здесь переходим на новую личность, старая не воскресает', async () => {
    const box = { value: '' }
    cloudOf(box)
    const old = await player('Аня')
    const st = JSON.parse(server.get('mindloop.mock') as string) as { players: Record<string, unknown> }
    server.set('mindloop.mock', JSON.stringify({ ...st, players: {} })) // удалился на другом телефоне…
    box.value = JSON.stringify({ device: '11111111-2222-4333-8444-555555555555', secret: 'a'.repeat(32), name: 'Аня' }) // …и включил снова
    const g = await launch(old.box, 'Аня')
    await g.so.loadFriends(true)
    await g.so.loadFriends(true)
    expect(g.st.getFriends().device).toBe('11111111-2222-4333-8444-555555555555')
    expect(Object.keys((JSON.parse(server.get('mindloop.mock') as string) as { players: object }).players)).toEqual(['11111111-2222-4333-8444-555555555555'])
  })

  it('удалил себя насовсем: другое устройство друзей выключает', async () => {
    const box = { value: '' }
    cloudOf(box)
    const old = await player('Аня')
    const st = JSON.parse(server.get('mindloop.mock') as string) as object
    server.set('mindloop.mock', JSON.stringify({ ...st, players: {} }))
    box.value = ''
    const g = await launch(old.box, 'Аня')
    await g.so.loadFriends(true)
    expect(g.st.getFriends()).toMatchObject({ on: false, device: '' })
  })

  it('облако молчит: новую личность поверх прежней не заводим', async () => {
    cloudOf({ value: '', ok: false })
    const g = await launch(phone(), 'Аня')
    expect(await g.so.enableFriends()).toBe(false)
    expect(g.st.getFriends()).toMatchObject({ on: null, device: '' })
  })
})

describe('приглашение в друзья', () => {
  beforeEach(() => { server.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('друзья уже включены: вход по ссылке, возврат сети и список друзей никого не добавляют', async () => {
    const a = await player('Аня')
    const b = await player('Боря')
    const g = await launch(b.box, 'Боря', a.code)
    await g.so.sync()
    await g.so.loadFriends(true)
    expect(g.accepts()).toBe(0)
    expect(links()).toBe(0)
    expect(g.so.pendingInvite()).toBe(a.code)
  })

  it('«Добавить»: двойное нажатие — один запрос и одна связь; ждущего приглашения больше нет', async () => {
    const a = await player('Аня')
    const b = await player('Боря')
    const g = await launch(b.box, 'Боря', a.code)
    expect(await Promise.all([g.so.acceptInvite(a.code), g.so.acceptInvite(a.code)])).toEqual(['ok', 'ok'])
    expect(g.accepts()).toBe(1)
    expect(links()).toBe(1)
    expect(g.st.getFriends()).toMatchObject({ pending: '', notice: 'Новый друг: Аня' })
    // ту же ссылку открыли снова: спросим, но второй связи не будет
    const again = await launch(b.box, 'Боря', a.code)
    expect(again.so.pendingInvite()).toBe(a.code)
    expect(await again.so.acceptInvite(a.code)).toBe('ok')
    expect(again.st.getFriends().notice).toBe('Вы уже друзья: Аня')
    expect(links()).toBe(1)
  })

  it('после «Убрать друга» старая ссылка сама ничего не возвращает: нужно новое «Добавить»', async () => {
    const a = await player('Аня')
    const b = await player('Боря')
    const g = await launch(b.box, 'Боря', a.code)
    await g.so.acceptInvite(a.code)
    const list = await g.so.loadFriends(true)
    expect(await g.so.removeFriend(list.ok ? (list.data.rows.find((r) => r.ref)?.ref ?? '') : '')).toBe(true)
    expect(links()).toBe(0)
    const old = await launch(b.box, 'Боря', a.code)
    await old.so.loadFriends(true)
    expect([old.accepts(), links()]).toEqual([0, 0])
    expect(old.so.pendingInvite()).toBe(a.code)
    expect(await old.so.acceptInvite(a.code)).toBe('ok')
    expect(links()).toBe(1)
  })

  it('отказ очищает только приглашение: друзья, чаты и личность прежние, в сеть ничего не ушло', async () => {
    const a = await player('Аня')
    const c = await player('Вера')
    const b = await player('Боря')
    const g0 = await launch(b.box, 'Боря', c.code)
    await g0.so.acceptInvite(c.code)
    g0.st.setFriends({ ...g0.st.getFriends(), chats: ['chat1'] })
    const g = await launch(b.box, 'Боря', a.code)
    const before = g.st.getFriends()
    const n = g.net.log.length
    g.so.skipInvite(a.code)
    g.so.captureInvite() // догрузился Telegram: та же ссылка пришла второй раз
    expect(g.st.getFriends()).toEqual({ ...before, pending: '' })
    expect(g.net.log).toHaveLength(n)
    expect(links()).toBe(1)
  })

  it('перезагрузка страницы не спрашивает второй раз о той же ссылке, новое открытие — спрашивает', async () => {
    const a = await player('Аня')
    const b = await player('Боря')
    const session = phone()
    const g = await launch(b.box, 'Боря', a.code, { session })
    g.so.skipInvite(a.code)
    expect((await launch(b.box, 'Боря', a.code, { session, type: 'reload' })).so.pendingInvite()).toBe('')
    expect((await launch(b.box, 'Боря', a.code, { session })).so.pendingInvite()).toBe(a.code)
    // без ответа приглашение ждёт и после перезагрузки
    expect((await launch(b.box, 'Боря', a.code, { session, type: 'reload' })).so.pendingInvite()).toBe(a.code)
  })

  it('старое ждущее приглашение из прошлой версии: показываем, но не принимаем', async () => {
    const a = await player('Аня')
    const b = await player('Боря')
    const raw = JSON.parse(b.box.getItem('mindloop.v1') as string) as { friends: { pending: string } }
    raw.friends.pending = a.code
    b.box.setItem('mindloop.v1', JSON.stringify(raw))
    const g = await launch(b.box, 'Боря')
    expect(g.so.pendingInvite()).toBe(a.code)
    expect([g.accepts(), links()]).toEqual([0, 0])
  })

  it('новая установка: до «Добавить» в сеть ничего; «Добавить» включает друзей, чат — только по отдельному «да»', async () => {
    const a = await player('Аня')
    const g = await launch(phone(), 'Боря', a.code)
    expect(g.st.getFriends()).toMatchObject({ on: null, pending: a.code, device: '' })
    const n = g.net.log.length
    g.so.skipInvite(a.code)
    expect(g.net.log).toHaveLength(n)
    expect(g.st.getFriends()).toMatchObject({ on: null, pending: '', device: '' })
    const fresh = await launch(phone(), 'Боря', a.code)
    expect(await fresh.so.acceptInvite(a.code)).toBe('ok')
    expect(fresh.st.getFriends()).toMatchObject({ on: true, chats: [], pending: '' })
    expect([fresh.accepts(), links()]).toEqual([1, 1])
  })

  it('включить друзей самому — ещё не ответ на приглашение; «Не сейчас» при включении его тоже не трогает', async () => {
    const a = await player('Аня')
    const g = await launch(phone(), 'Боря', a.code)
    g.so.declineFriends()
    expect(g.so.pendingInvite()).toBe(a.code)
    await g.so.enableFriends()
    expect([g.accepts(), links()]).toEqual([0, 0])
    expect(g.so.pendingInvite()).toBe(a.code)
  })

  it('новый телефон, личность из облака: друзья возвращаются, приглашение всё равно ждёт; своя ссылка — не приглашение', async () => {
    const a = await player('Аня')
    const b = await player('Боря')
    const { device, secret, name } = (await launch(b.box, 'Боря')).st.getFriends()
    vi.stubGlobal('Telegram', { WebApp: { CloudStorage: { getItem: (_k: string, cb: (e: null, v: string) => void) => cb(null, JSON.stringify({ device, secret, name })), setItem: () => {} } } })
    const g = await launch(phone(), 'Боря', a.code)
    await g.so.enableFriends()
    expect(g.st.getFriends()).toMatchObject({ on: true, device, invite: b.code, pending: a.code })
    expect([g.accepts(), links()]).toEqual([0, 0])
    const own = await launch(phone(), 'Боря', b.code)
    await own.so.enableFriends()
    expect(own.so.pendingInvite()).toBe('')
    expect((await launch(b.box, 'Боря', b.code)).so.pendingInvite()).toBe('')
  })

  it('два приглашения подряд: ждёт последнее; ответ по одному не трогает другое', async () => {
    const [a, c, b] = [await player('Аня'), await player('Вера'), await player('Боря')]
    await launch(b.box, 'Боря', a.code)
    const g = await launch(b.box, 'Боря', c.code)
    expect(g.so.pendingInvite()).toBe(c.code)
    expect(await g.so.acceptInvite(a.code)).toBe('ok') // на экране было показано первое
    expect(g.st.getFriends().notice).toBe('Новый друг: Аня')
    expect(g.so.pendingInvite()).toBe(c.code)
    expect(links()).toBe(1)
  })

  it('потеря сети: «не получилось», приглашение ждёт; сеть вернулась — само не принимается, повтор срабатывает', async () => {
    const a = await player('Аня')
    const g = await launch(phone(), 'Боря', a.code, { offline: true })
    expect(await g.so.acceptInvite(a.code)).toBe('fail')
    expect(g.so.pendingInvite()).toBe(a.code)
    g.net.offline = false
    await g.so.sync()
    expect([g.accepts(), links()]).toEqual([0, 0])
    expect(await g.so.acceptInvite(a.code)).toBe('ok')
    expect(links()).toBe(1)
  })

  it('база молчит: «Друзья» сдаются после первого же запроса, а не ждут каждый по очереди', async () => {
    const a = await player('Аня')
    const g = await launch(a.box, 'Аня')
    g.st.setFriends({ ...g.st.getFriends(), invite: '' }, false)
    let asked = 0
    Object.defineProperty(g.net, 'offline', { get: () => { asked++; return true } })
    expect(await g.so.loadFriends()).toEqual({ ok: false, error: 'offline' })
    expect(asked).toBe(1)
  })

  it('два ответа одновременно: у каждого приглашения свой', async () => {
    const [a, c, b] = [await player('Аня'), await player('Вера'), await player('Боря')]
    const g = await launch(b.box, 'Боря', a.code)
    expect(await Promise.all([g.so.acceptInvite(a.code), g.so.acceptInvite('abcdef0123'), g.so.acceptInvite(c.code)])).toEqual(['ok', 'gone', 'ok'])
    expect(links()).toBe(2)
  })

  it('ссылка не действует — приглашение закрыто; сервер нас забыл — регистрируемся заново и добавляем', async () => {
    const a = await player('Аня')
    const b = await player('Боря')
    const g = await launch(b.box, 'Боря', 'abcdef0123')
    expect(await g.so.acceptInvite('abcdef0123')).toBe('gone')
    expect(g.so.pendingInvite()).toBe('')
    const st = JSON.parse(server.get('mindloop.mock') as string) as { players: Record<string, unknown> }
    delete st.players[g.st.getFriends().device]
    server.set('mindloop.mock', JSON.stringify(st))
    const again = await launch(b.box, 'Боря', a.code)
    expect(await again.so.acceptInvite(a.code)).toBe('ok')
    expect(links()).toBe(1)
  })
})
