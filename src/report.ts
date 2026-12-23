// «Написать о проблеме» и отчёты об ошибках. Без имени и номера игрока: только текст, версия, экран и вид устройства (ios, android…).
import { CONFIG } from './config'
import { NOTE_MAX, cleanError, worthSending } from './lib/report'
import { DB } from './net'
import { client } from './social'
import { NET_MODE } from './state'
import { platform } from './telegram'

let screen = 'start'
export const setScreen = (s: string): void => { screen = s }

async function send(kind: 'note' | 'error', body: string): Promise<'ok' | 'full' | 'fail'> {
  const c = await client()
  if (!c) return 'fail'
  const r = await c.report(kind, CONFIG.version, screen, platform(), body)
  return r.ok && r.data === 'ok' ? 'ok' : r.ok && r.data === 'too_many' ? 'full' : 'fail'
}
export async function sendNote(text: string): Promise<'ok' | 'full' | 'fail'> {
  const r = await send('note', text.trim().slice(0, NOTE_MAX))
  // Сообщение уже в базе. Этот пустой запрос просит бота сразу переслать его автору; не дойдёт — бот перешлёт вечером.
  if (r === 'ok' && NET_MODE === 'real') void fetch(`${DB.url}/functions/v1/mindloop-bot?notes=1`, { method: 'POST', mode: 'no-cors', keepalive: true }).catch(() => {})
  return r
}

const told = new Set<string>()
/** За один запуск — не больше трёх разных ошибок. */
export function reportError(x: unknown): void {
  const text = cleanError(x)
  if (told.size >= 3 || told.has(text) || !worthSending(text)) return
  told.add(text)
  void send('error', text).catch(() => {})
}
export function watchCrashes(): void {
  globalThis.addEventListener('error', (e) => { if (e.error) reportError(e.error) })
  globalThis.addEventListener('unhandledrejection', (e) => reportError(e.reason))
}
