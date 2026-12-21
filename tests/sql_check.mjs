// Проверка SQL без настоящей базы: поднимает Postgres в памяти (PGlite, WASM), создаёт роли anon/authenticated как в Supabase,
// выполняет supabase/mindloop-проверка.sql (там схема + проверки) и ждёт ошибку ALL_OK; потом ставит mindloop.sql
// отдельно, дважды (повтор безопасен), и гоняет только тело проверки на уже готовой схеме.
// Запуск: node tests/sql_check.mjs. Это не настоящая база Supabase: pg_cron, Vault и настройки платформы здесь не проверяются.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from './sql_build.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const schema = readFileSync(join(root, 'supabase/mindloop.sql'), 'utf8')
const body = readFileSync(join(root, 'tests/sql/selftest-body.sql'), 'utf8')
const shipped = readFileSync(join(root, 'supabase/mindloop-проверка.sql'), 'utf8')

const fail = (m) => { console.error('SQL: ' + m); process.exit(1) }
if (shipped !== build()) fail('mindloop-проверка.sql устарел, выполни node tests/sql_build.mjs')
const code = schema.replace(/--.*$/gm, '')
if (/\bnet\.|hamster_|cron\.|vault\./i.test(code)) fail('в mindloop.sql есть чужие объекты (net., hamster_, cron., vault.)')
if (/\bdrop\s+(table|function)/i.test(code)) fail('в mindloop.sql есть drop')
for (const m of schema.matchAll(/create or replace function public\.(\w+)/g)) if (!m[1].startsWith('mindloop_')) fail('функция без приставки: ' + m[1])

async function fresh() {
  const db = new PGlite()
  await db.exec(`create role anon nologin; create role authenticated nologin;`)
  return db
}
async function expectAllOk(db, sql, label) {
  try { await db.exec(sql) } catch (e) {
    const msg = String(e.message ?? e)
    if (msg.includes('ALL_OK')) return
    fail(`${label}: ${msg}`)
  }
  fail(`${label}: ожидалась ошибка ALL_OK, её нет`)
}

// 1) самопроверка на пустой базе (схема внутри)
let db = await fresh()
await expectAllOk(db, shipped, 'на пустой базе')
const left = await db.query(`select count(*)::int as n from pg_tables where tablename like 'mindloop\\_%'`)
console.log(`на пустой базе: ALL_OK; таблиц mindloop_ после отката: ${left.rows[0].n}`)
if (left.rows[0].n !== 0) fail('после проверки остались таблицы (откат не сработал)')
await db.close()

// 2) схема дважды, потом тело проверки на готовой схеме
db = await fresh()
await db.exec(schema)
await db.exec(schema)
await expectAllOk(db, body, 'на готовой схеме')
const rows = await db.query(`select count(*)::int as n from mindloop_players`)
console.log(`на готовой схеме (схема поставлена дважды): ALL_OK; игроков после отката: ${rows.rows[0].n}`)
if (rows.rows[0].n !== 0) fail('проверка оставила игроков')
await db.close()
console.log('SQL: всё хорошо (PGlite, не настоящая база)')
