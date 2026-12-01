// Проверка запрещённых слов в src/ — список «нельзя» из CLAUDE.md проекта (раздел «Честность про мозг»).
// Игра не обещает того, чего наука не подтвердила (урок штрафа Lumosity, FTC 2016).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const FORBIDDEN = [
  /повышает\s+IQ/i,
  /\bIQ\b/,
  /делает\s+умнее/i,
  /улучшает\s+память\s+в\s+жизни/i,
  /защищает\s+от\s+деменции/i,
  /научно\s+доказано/i,
  /прокач/i,
  /[+＋]\s*\d+\s*%\s*к\s+памяти/i,
]

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* files(p)
    else if (/\.(tsx?|css|html|json|svg)$/.test(name) && !/\.test\.ts$/.test(name)) yield p
  }
}

const hits = []
for (const f of files('src')) {
  const text = readFileSync(f, 'utf8')
  for (const re of FORBIDDEN) if (re.test(text)) hits.push(`${f}: ${re}`)
}
if (hits.length) {
  console.error('Запрещённые слова в src/:\n' + hits.join('\n'))
  process.exit(1)
}
console.log('Запрещённых слов в src/ нет.')
