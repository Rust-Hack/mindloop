import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Запрещённые слова из «Честность про мозг» (CLAUDE.md проекта). Те же правила в scripts/check-words.mjs.
const FORBIDDEN = [/повышает\s+IQ/i, /\bIQ\b/, /делает\s+умнее/i, /улучшает\s+память\s+в\s+жизни/i, /защищает\s+от\s+деменции/i, /научно\s+доказано/i, /[+＋]\s*\d+\s*%\s*к\s+памяти/i, /прокач/i]

function* files(dir: string): Generator<string> {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) yield* files(p)
    else if (/\.(tsx?|css|html)$/.test(n) && !n.endsWith('.test.ts')) yield p
  }
}

describe('честность про мозг', () => {
  it('в src/ нет слов из списка «нельзя»', () => {
    const hits: string[] = []
    for (const f of files(join(import.meta.dirname, '..', 'src'))) for (const re of FORBIDDEN) if (re.test(readFileSync(f, 'utf8'))) hits.push(`${f}: ${re}`)
    expect(hits).toEqual([])
  })
})
