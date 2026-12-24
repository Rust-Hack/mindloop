import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Контраст ≥ 3:1 для обводки значков (цвет текста на цвете карточки) в светлой и тёмной теме.
const css = readFileSync(join(import.meta.dirname, '..', 'src', 'index.css'), 'utf8')

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * (c[0] as number) + 0.7152 * (c[1] as number) + 0.0722 * (c[2] as number)
}
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]
  return (x + 0.05) / (y + 0.05)
}
const token = (block: string, name: string) => new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block)?.[1] as string

describe('контраст', () => {
  const light = /:root\s*\{([^}]*)\}/.exec(css)?.[1] as string
  const dark = /prefers-color-scheme: dark\)\s*\{\s*:root[^{]*\{([^}]*)\}/.exec(css)?.[1] as string
  const forced = /:root\[data-theme='dark'\]\s*\{([^}]*)\}/.exec(css)?.[1] as string
  it('тёмная тема Telegram и тёмная тема телефона — одни и те же цвета', () => {
    for (const n of ['--bg', '--text', '--hint', '--accent', '--accent-text', '--coral', '--danger', '--card']) expect(token(forced, n)).toBe(token(dark, n))
  })
  it('красный текст («Удалить», «Начать с чистого листа») читается: ≥ 4,5:1', () => {
    for (const t of [light, dark]) for (const on of ['--bg', '--card']) expect(ratio(token(t, '--danger'), token(t, on))).toBeGreaterThanOrEqual(4.5)
  })
  it('обводка значков и текст читаются на карточке (≥ 3:1) в обеих темах', () => {
    for (const t of [light, dark]) {
      expect(ratio(token(t, '--text'), token(t, '--card'))).toBeGreaterThanOrEqual(3)
      expect(ratio(token(t, '--text'), token(t, '--bg'))).toBeGreaterThanOrEqual(3)
      expect(ratio(token(t, '--hint'), token(t, '--card'))).toBeGreaterThanOrEqual(3)
    }
  })
})
