import { beforeEach, describe, expect, it, vi } from 'vitest'

// Копия в облаке Telegram: настоящие backup.ts, state.ts и telegram.ts, облако понарошку — одно на все «телефоны».
const cloud = new Map<string, string>()
const net = { down: false, failAfter: Infinity }
const cs = {
  getItem: (k: string, cb: (e: unknown, v?: string) => void) => (net.down ? cb('ERR') : cb(null, cloud.get(k) ?? '')),
  setItem: (k: string, v: string, cb?: (e: unknown, ok?: boolean) => void) => {
    if (net.down || net.failAfter-- <= 0) return cb?.('ERR')
    if (v.length > 4096) return cb?.('VALUE_INVALID')
    cloud.set(k, v); cb?.(null, true)
  },
}
function phone(): Storage {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size } }
}
async function launch(box: Storage) {
  vi.resetModules()
  vi.stubGlobal('localStorage', box)
  vi.stubGlobal('window', { Telegram: { WebApp: { CloudStorage: cs, isVersionAtLeast: () => true } } })
  vi.stubGlobal('document', { addEventListener() {}, visibilityState: 'visible' })
  return { st: await import('./state'), bk: await import('./backup') }
}
const day = (date: string) => ({ date, memorized: false, yesterday: null, tasks: { find: { correct: 5, total: 6 } } })
const days = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10); return [d, day(d)] }))
async function player(n: number) {
  const box = phone()
  const g = await launch(box)
  g.st.patch({ days: days(n) } as never)
  return { box, ...g }
}

describe('копия прогресса', () => {
  beforeEach(() => { cloud.clear(); net.down = false; net.failAfter = Infinity; vi.unstubAllGlobals() })

  it('сжатие туда и обратно, с русским текстом', async () => {
    const { bk } = await launch(phone())
    const text = JSON.stringify({ a: 'Капсула — маяк', b: 'x'.repeat(50_000) })
    const p = await bk.pack(text)
    expect(p.length).toBeLessThan(text.length / 10)
    expect(await bk.unpack(p)).toBe(text)
  })

  it('новый телефон: копию предлагаем, «Продолжить» возвращает прогресс', async () => {
    const a = await player(12)
    expect(await a.bk.turnOn()).toBe('ok')
    const b = await launch(phone())
    let asked = 0
    await b.bk.startBackup(() => { asked++ })
    const offer = b.bk.copyOffer()
    expect(asked).toBe(1)
    expect(offer).toMatchObject({ days: 12 })
    expect(await b.bk.restore(offer!)).toBe('ok')
    expect(b.st.getSave().days).toEqual(a.st.getSave().days)
    expect(b.bk.copyOffer()).toBeNull()
  })

  it('«Продолжить» с копии: счётчики один раз видят, что прогресс приехал с другого телефона', async () => {
    const a = await player(2)
    await a.bk.turnOn()
    const b = await launch(phone()), seen: boolean[] = []
    b.st.subscribe(() => { seen.push(b.st.fromCopy()) })
    expect(await b.bk.restore((await b.bk.readHead()) as never)).toBe('ok')
    b.st.patch({ soundOn: false })
    expect(seen.filter(Boolean)).toHaveLength(1)
    expect(seen.at(-1)).toBe(false)
  })

  it('после первого вызова копия включается сама; выключил — сама больше не включается', async () => {
    const g = await launch(phone())
    await g.bk.startBackup(() => {})
    g.st.patch({ soundOn: false })
    expect(g.st.getSave().backup).toBeNull()
    g.st.patch({ days: days(1) } as never)
    await vi.waitFor(() => expect(cloud.get('mindloop_copy')).toBeTruthy())
    expect(g.bk.state.last).toBe('ok')
    expect(await g.bk.turnOff()).toBe(true)
    g.st.patch({ days: days(2) } as never)
    await new Promise((r) => setTimeout(r, 20))
    expect(g.st.getSave().backup).toBeNull()
    expect(cloud.get('mindloop_copy')).toBe('')
  })

  it('сама включается, но чужую копию в облаке не затирает', async () => {
    const a = await player(12)
    await a.bk.turnOn()
    const head = cloud.get('mindloop_copy')
    const b = await player(1)
    await b.bk.startBackup(() => {})
    await vi.waitFor(() => expect(b.bk.state.last).toBe('other'))
    expect(cloud.get('mindloop_copy')).toBe(head)
    expect(b.st.getSave().backup).toBeNull()
  })

  it('новый телефон, плохая связь: облако сначала молчит или отвечает долго — копию всё равно предлагаем', async () => {
    const a = await player(12)
    await a.bk.turnOn()
    const was = cs.getItem
    vi.useFakeTimers()
    try {
      net.down = true
      const b = await launch(phone())
      let asked = 0
      void b.bk.startBackup(() => { asked++ })
      await vi.advanceTimersByTimeAsync(1000)
      expect(b.bk.copyOffer()).toBeNull()
      net.down = false
      await vi.advanceTimersByTimeAsync(10_000)
      expect(b.bk.copyOffer()).toMatchObject({ days: 12 })
      expect(asked).toBe(1)
      // ответ идёт три секунды
      cs.getItem = (k, cb) => { setTimeout(() => was(k, cb), 3000) }
      const c = await launch(phone())
      void c.bk.startBackup(() => {})
      await vi.advanceTimersByTimeAsync(3500)
      expect(c.bk.copyOffer()).toMatchObject({ days: 12 })
      // начал играть, пока облако молчало: не мешаем
      net.down = true
      const d = await launch(phone())
      void d.bk.startBackup(() => { asked++ })
      await vi.advanceTimersByTimeAsync(3500)
      d.st.patch({ days: days(1) } as never)
      net.down = false
      await vi.advanceTimersByTimeAsync(120_000)
      expect(d.bk.copyOffer()).toBeNull()
      expect(d.bk.state.last).toBe('other') // своя копия сама включилась, но прежнюю в облаке не затёрла: игрок выберет
      expect(cloud.get('mindloop_copy')).toContain('"days":12')
    } finally { cs.getItem = was; vi.useRealTimers() }
  })

  it('старый телефон после переезда копию не затирает и чужую при выключении не удаляет', async () => {
    const a = await player(3)
    await a.bk.turnOn()
    const b = await launch(phone())
    await b.bk.restore((await b.bk.readHead()) as never)
    const mine = cloud.get('mindloop_copy')
    const again = await launch(a.box)
    expect(await again.bk.writeCopy()).toBe('other')
    expect(await again.bk.turnOff()).toBe(true)
    expect(cloud.get('mindloop_copy')).toBe(mine)
  })

  it('связь оборвалась посреди записи: прошлая копия цела и читается', async () => {
    const a = await player(5)
    await a.bk.turnOn()
    a.st.patch({ days: days(6) } as never)
    net.failAfter = 0
    expect(await a.bk.writeCopy()).toBe('fail')
    net.failAfter = 1 // часть записалась, оглавление — нет
    expect(await a.bk.writeCopy()).toBe('fail')
    net.failAfter = Infinity
    const head = await a.bk.readHead()
    expect(head).toMatchObject({ days: 5 })
    expect(Object.keys((await a.bk.readCopy(head as never) as { days: object }).days)).toHaveLength(5)
  })

  it('копия неполная или испорчена: прогресс на телефоне не меняется', async () => {
    const a = await player(5)
    await a.bk.turnOn()
    const head = await a.bk.readHead()
    const key = [...cloud.keys()].find((k) => k !== 'mindloop_copy') as string
    cloud.set(key, `${(cloud.get(key) as string).slice(0, -9)}AAAAAAAAA`)
    const b = await launch(phone())
    expect(await b.bk.restore(head as never)).toBe('fail')
    expect(b.st.getSave().days).toEqual({})
    expect(b.bk.parseHead('{"v":1}')).toBeNull()
    expect(b.bk.parseHead('не json')).toBeNull()
  })

  it('облако молчит: «выключить» не выключает втихую, повтор убирает копию', async () => {
    const a = await player(2)
    await a.bk.turnOn()
    net.down = true
    expect(await a.bk.turnOff()).toBe(false)
    expect(a.st.getSave().backup).not.toBeNull()
    net.down = false
    expect(await a.bk.turnOff()).toBe(true)
    expect(a.st.getSave().backup).toBeNull()
    expect([...cloud.values()].join('')).toBe('')
  })
  it('выключили при связи: в облаке ничего не осталось', async () => {
    const a = await player(2)
    await a.bk.turnOn()
    await a.bk.writeCopy() // вторая запись ложится в другое место: убрать надо оба
    const going = a.bk.writeCopy() // и ту, что ещё идёт
    expect(await a.bk.turnOff()).toBe(true)
    await going
    expect([...cloud.values()].join('')).toBe('')
  })

  it('пока смотрели на предложение, другой телефон доиграл: возвращается свежая копия, а не показанная', async () => {
    const a = await player(5)
    await a.bk.turnOn()
    const b = await launch(phone())
    await b.bk.startBackup(() => {})
    const old = b.bk.copyOffer()
    const mine = localStorage
    vi.stubGlobal('localStorage', a.box)
    a.st.patch({ days: days(9) } as never)
    expect([await a.bk.writeCopy(), await a.bk.writeCopy()]).toEqual(['ok', 'ok'])
    vi.stubGlobal('localStorage', mine)
    expect(await b.bk.restore(old!)).toBe('ok')
    expect(Object.keys(b.st.getSave().days)).toHaveLength(9)
    expect(await b.bk.readHead()).toMatchObject({ days: 9 })
  })

  it('начал играть, пока копия грузится: ответы не пропадают', async () => {
    const a = await player(5)
    await a.bk.turnOn()
    const b = await launch(phone())
    await b.bk.startBackup(() => {})
    const p = b.bk.restore(b.bk.copyOffer()!)
    b.st.patch({ days: { '2026-12-22': day('2026-12-22') } } as never)
    expect(await p).toBe('played')
    expect(Object.keys(b.st.getSave().days)).toEqual(['2026-12-22'])
  })

  it('пришёл по ссылке друга на новый телефон: приглашение переживает возврат копии', async () => {
    const a = await player(5)
    await a.bk.turnOn()
    const b = await launch(phone())
    b.st.setFriends({ ...b.st.getFriends(), pending: 'abcdef0123' })
    expect(await b.bk.restore((await b.bk.readHead()) as never)).toBe('ok')
    expect(b.st.getFriends().pending).toBe('abcdef0123')
  })

  it('взял копию другого телефона, где напоминаний не было: включённые здесь остаются', async () => {
    const a = await player(5)
    await a.bk.turnOn()
    const b = await launch(phone())
    b.st.patch({ remind: true })
    expect(await b.bk.restore((await b.bk.readHead()) as never)).toBe('ok')
    expect(b.st.getSave().remind).toBe(true)
  })

  it('закрыли игру раньше, чем копия дописалась: при следующем запуске она дописывается сама', async () => {
    const a = await player(3)
    await a.bk.turnOn()
    a.st.patch({ days: days(4) } as never) // и сразу закрыли
    vi.useFakeTimers()
    const again = await launch(a.box)
    await again.bk.startBackup(() => {})
    vi.advanceTimersByTime(5000)
    vi.useRealTimers()
    await again.bk.writeCopy() // очередь: ждём ту запись
    expect(await again.bk.readHead()).toMatchObject({ days: 4 })
  })
})
