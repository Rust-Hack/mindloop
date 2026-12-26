// Собирает supabase/mindloop-selftest.sql = заголовок + вся схема (supabase/mindloop.sql) + тело проверки (tests/sql/selftest-body.sql).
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
const read = (p) => readFileSync(join(root, p), 'utf8')
export const build = () => header + '\n' + read('supabase/mindloop.sql') + '\n' + read('tests/sql/selftest-body.sql')
/** То же для версии 2.0: сообщения о проблемах и напоминания. */
export const build2 = () =>
  header.replace('(версия 0.6)', '(версия 2.0)').replaceAll('mindloop.sql', 'mindloop-2.sql') + '\n' + read('supabase/mindloop-2.sql') + '\n' + read('tests/sql/selftest2-body.sql')

/** То же для версии 1.9: безымянные счётчики. Стоят поверх mindloop-2.sql (нужна таблица автора). */
export const build3 = () =>
  header.replace('(версия 0.6)', '(версия 1.9)').replaceAll('mindloop.sql', 'mindloop-3.sql') + '\n' + read('supabase/mindloop-3.sql') + '\n' + read('tests/sql/selftest3-body.sql')

/** То же для «Плюса»: покупки за звёзды. */
export const build4 = () =>
  header.replace('(версия 0.6)', '(Плюс)').replaceAll('mindloop.sql', 'mindloop-4.sql') + '\n' + read('supabase/mindloop-4.sql') + '\n' + read('tests/sql/selftest4-body.sql')

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [file, make] of [['mindloop-selftest.sql', build], ['mindloop-2-selftest.sql', build2], ['mindloop-3-selftest.sql', build3], ['mindloop-4-selftest.sql', build4]]) {
    if (!process.argv.includes('--check')) { writeFileSync(join(root, 'supabase', file), make()); continue }
    let cur = ''
    try { cur = read(`supabase/${file}`) } catch { /* нет файла */ }
    if (cur !== make()) { console.error(`${file} устарел: node tests/sql_build.mjs`); process.exit(1) }
  }
}
