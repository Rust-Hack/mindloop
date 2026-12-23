// «Написать о проблеме» и отчёты об ошибках. Без имени и номера игрока: только текст, версия, экран и вид устройства (ios, android…).
import { CONFIG } from './config'
import { NOTE_MAX, cleanError, worthSending } from './lib/report'
import { client } from './social'
import { platform } from './telegram'

let screen = 'start'
export const setScreen = (s: string): void => { screen = s }

async function send(kind: 'note' | 'error', body: string): Promise<'ok' | 'full' | 'fail'> {
  const c = await client()
  if (!c) return 'fail'
  const r = await c.report(kind, CONFIG.version, screen, platform(), body)
  return r.ok && r.data === 'ok' ? 'ok' : r.ok && r.data === 'too_many' ? 'full' : 'fail'
}
export const sendNote = (text: string): Promise<'ok' | 'full' | 'fail'> => send('note', text.trim().slice(0, NOTE_MAX))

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
