import { describe, expect, it } from 'vitest'
import { haptic, initTelegram, inTelegram, isTelegramUrl, share } from './telegram'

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
