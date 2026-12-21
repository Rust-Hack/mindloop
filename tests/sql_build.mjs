// Собирает supabase/mindloop-проверка.sql = заголовок + вся схема (supabase/mindloop.sql) + тело проверки (tests/sql/selftest-body.sql).
// Так самопроверку можно запускать ДО mindloop.sql: схема создаётся внутри того же запуска, а в конце ошибка ALL_OK откатывает всё.
// Использование: node tests/sql_build.mjs (записать) или node tests/sql_build.mjs --check (проверить, что файл свежий).
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const header = `-- Mindloop: самопроверка серверной части (версия 0.6). Запускать ПЕРВОЙ, до mindloop.sql, одним запуском (Run) в SQL Editor.
-- Файл собран скриптом tests/sql_build.mjs: внутри копия схемы из mindloop.sql и проверки всех функций.
-- Ничего не оставляет: в конце ВСЕГДА ошибка, и весь запуск откатывается (в том числе созданные таблицы и функции).
-- Ответ «ALL_OK» = всё хорошо. «ПРОВЕРКА N НЕ ПРОЙДЕНА …» = что-то не так, mindloop.sql запускать не надо.
-- Если после этого запуска таблицы mindloop_* всё же появились (редактор не откатил), ничего страшного: mindloop.sql безопасно перезапускается.
`
export const build = () =>
  header + '\n' + readFileSync(join(root, 'supabase/mindloop.sql'), 'utf8') + '\n' + readFileSync(join(root, 'tests/sql/selftest-body.sql'), 'utf8')

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = join(root, 'supabase/mindloop-проверка.sql')
  if (process.argv.includes('--check')) {
    let cur = ''
    try { cur = readFileSync(out, 'utf8') } catch { /* нет файла */ }
    if (cur !== build()) { console.error('mindloop-проверка.sql устарел: node tests/sql_build.mjs'); process.exit(1) }
  } else writeFileSync(out, build())
}
