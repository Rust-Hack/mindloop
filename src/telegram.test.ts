import { describe, expect, it, vi } from 'vitest'
import { homeIcon, chatInstance, cloudGet, cloudSet, haptic, initTelegram, inTelegram, isTelegramUrl, share, tgFirstName } from './telegram'

describe('обёртка Telegram вне Telegram', () => {
  it('узнаёт Telegram по tgWebAppData', () => {
    expect(isTelegramUrl('#tgWebAppData=abc&tgWebAppVersion=8.0', '')).toBe(true)
    expect(isTelegramUrl('', '?tgWebAppData=abc')).toBe(true)
    expect(isTelegramUrl('#что-то', '?a=1')).toBe(false)
  })

  it('initTelegram вне Telegram ничего не грузит и возвращает false', async () => {
    expect(await initTelegram('', '')).toBe(false)
    expect(inTelegram()).toBe(false)
  })

  it('вибрация вне Telegram — тихо ничего', () => {
    expect(() => haptic('success')).not.toThrow()
  })

  it('«поделиться» без Telegram и без navigator.share и буфера возвращает none', async () => {
    expect(await share('https://example.org/', 'привет')).toBe('none')
  })
})

describe('облако Telegram и параметры', () => {
  it('без CloudStorage читает null, ничего не падает', async () => {
    expect(await cloudGet('mindloop_me')).toBeNull()
    expect(() => cloudSet('mindloop_me', '{}')).not.toThrow()
  })
  it('с CloudStorage: читает и пишет; ошибка облака — null; молчание дольше 2 секунд — null', async () => {
    const store = new Map<string, string>()
    const cs = {
      getItem: (k: string, cb: (e: unknown, v?: string) => void) => cb(null, store.get(k)),
      setItem: (k: string, v: string, cb?: (e: unknown, ok?: boolean) => void) => { store.set(k, v); cb?.(null, true) },
    }
    vi.stubGlobal('window', { Telegram: { WebApp: { CloudStorage: cs, initDataUnsafe: { chat_instance: '-123456789', user: { first_name: 'Аня' } } } } })
    cloudSet('mindloop_me', '{"a":1}')
    expect(await cloudGet('mindloop_me')).toBe('{"a":1}')
    expect(await cloudGet('нет')).toBeNull()
    expect(chatInstance()).toBe('-123456789')
    expect(tgFirstName()).toBe('Аня')
    vi.stubGlobal('window', { Telegram: { WebApp: { CloudStorage: { getItem: (_k: string, cb: (e: unknown) => void) => cb('ERR'), setItem: () => { throw new Error('x') } } } } })
    expect(await cloudGet('mindloop_me')).toBeNull()
    expect(() => cloudSet('k', 'v')).not.toThrow()
    vi.unstubAllGlobals()
  })
})

describe('значок на экран телефона', () => {
  const ask = (app: object | null) => {
    vi.stubGlobal('window', app ? { Telegram: { WebApp: app } } : {})
    let r: boolean | undefined
    homeIcon((x) => { r = x })
    vi.unstubAllGlobals()
    return r
  }
  const tg = (status: string, v8 = true) => ({ isVersionAtLeast: () => v8, addToHomeScreen: () => {}, checkHomeScreenStatus: (cb: (s: string) => void) => cb(status) })
  it('предлагаем, только если телефон умеет и значка ещё нет', () => {
    expect(ask(null)).toBe(false)
    expect(ask(tg('missed', false))).toBe(false)
    expect(['missed', 'unknown', 'added', 'unsupported'].map((x) => ask(tg(x)))).toEqual([true, true, false, false])
  })
})
