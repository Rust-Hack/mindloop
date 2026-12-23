import { describe, expect, it } from 'vitest'
import { cleanError, worthSending } from './report'

describe('отчёт об ошибке', () => {
  it('данных игрока из адреса в нём нет, место в коде есть', () => {
    const e = new TypeError('x is undefined at https://rust-hack.github.io/mindloop/#tgWebAppData=user%3D123456789&hash=abc')
    e.stack = 'TypeError: x\n    at f (https://rust-hack.github.io/mindloop/assets/index-Ab1.js?tgWebAppData=secret:10:2045)\n    at <anonymous>'
    const t = cleanError(e)
    expect(t).not.toMatch(/tgWebApp|123456789|secret|hash=|github/)
    expect(t).toContain('at f (index-Ab1.js:10:2045)')
    expect(cleanError({ a: 1 })).toBe('неизвестная ошибка')
    expect(cleanError('номер 1234567890')).toBe('номер N')
    expect(cleanError(new Error('я'.repeat(5000))).length).toBe(900)
  })
  it('обрыв связи и шум браузера не отправляем', () => {
    for (const x of ['TypeError: Failed to fetch', 'TypeError: Load failed', 'Script error.', 'ResizeObserver loop completed', 'Failed to fetch dynamically imported module']) expect(worthSending(x)).toBe(false)
    expect(worthSending('TypeError: x is undefined')).toBe(true)
  })
})
