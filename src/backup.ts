// Копия прогресса в личном облаке Telegram этого игрока. С первого пройденного вызова включается сама, выключить можно в «Настройках»; наш сервер копию не видит.
// Пишем в свободное место и только потом меняем оглавление: оборвалась связь — прошлая копия цела.
import { plural } from './lib/dates'
import { applyCopy, getSave, isFresh, onStored, setBackup, today } from './state'
import { readSave, type SaveData } from './storage'
import { cloudRead, cloudWrite, hasCloud } from './telegram'

const HEAD = 'mindloop_copy'
/** В одно значение облака помещается 4096 знаков. */
const PART = 4000
const PARTS_MAX = 100
const WAIT_MS = 4000
const RETRY_MS = 60_000
/** Экран облака не ждёт, поэтому на медленной связи ждать ответа можно дольше обычного. */
const READ_MS = 8000
/** Новый телефон, облако не ответило: через сколько спросить снова. Иначе игрок решит, что прогресс пропал. */
const ASK_AGAIN_MS = [2000, 5000, 15_000, 30_000]

export interface CopyHead { v: 1; /** Чья копия: у каждого телефона свой номер. */ id: string; date: string; days: number; slot: 'a' | 'b'; n: number; size: number }
const partKey = (slot: string, i: number): string => `${HEAD}_${slot}${i}`

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer())
}
const toBase64 = (b: Uint8Array): string => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s) }
const fromBase64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

/** Сжатый текст сохранения: `g` — со сжатием, `p` — без него (старый телефон). */
export async function pack(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text)
  return typeof CompressionStream === 'function' ? `g${toBase64(await through(bytes, new CompressionStream('gzip')))}` : `p${toBase64(bytes)}`
}
export async function unpack(packed: string): Promise<string> {
  const bytes = fromBase64(packed.slice(1))
  return new TextDecoder().decode(packed[0] === 'g' ? await through(bytes, new DecompressionStream('gzip')) : bytes)
}

export function parseHead(raw: string): CopyHead | null {
  try {
    const x = JSON.parse(raw) as Partial<CopyHead>
    const ok = x.v === 1 && typeof x.id === 'string' && typeof x.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(x.date) && (x.slot === 'a' || x.slot === 'b')
      && Number.isInteger(x.n) && (x.n as number) > 0 && (x.n as number) <= PARTS_MAX && Number.isInteger(x.size)
    return ok ? { ...(x as CopyHead), days: Math.max(0, Math.round(Number(x.days) || 0)) } : null
  } catch {
    return null
  }
}

/** Что лежит в облаке: null — копии нет, false — облако не ответило. */
export async function readHead(): Promise<CopyHead | null | false> {
  const r = await cloudRead(HEAD, READ_MS)
  return !r.ok ? false : r.value ? parseHead(r.value) : null
}

/** Записи, выключение и возврат идут строго по очереди: две сразу смешали бы части двух копий. */
let queue: Promise<unknown> = Promise.resolve()
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const p = queue.then(job, job)
  queue = p.catch(() => {})
  return p
}

export type WriteResult = 'ok' | 'fail' | 'other' | 'big'
/** Записать копию. `force` — поверх копии другого телефона (по кнопке). */
export const writeCopy = (force = false): Promise<WriteResult> => inTurn(() => write(force))
async function write(force: boolean): Promise<WriteResult> {
  const save = getSave()
  const id = save.backup?.id
  if (!id) return 'fail'
  const head = await readHead()
  if (head === false) return 'fail'
  if (head && head.id !== id && !force) return 'other'
  const packed = await pack(JSON.stringify(save))
  const n = Math.ceil(packed.length / PART)
  if (n > PARTS_MAX) return 'big'
  const slot = head?.slot === 'a' ? 'b' : 'a'
  for (let i = 0; i < n; i++) if (!(await cloudWrite(partKey(slot, i), packed.slice(i * PART, (i + 1) * PART)))) return 'fail'
  const next: CopyHead = { v: 1, id, date: today(), days: Object.keys(save.days).length, slot, n, size: packed.length }
  return (await cloudWrite(HEAD, JSON.stringify(next))) ? 'ok' : 'fail'
}

/** Прочитать копию целиком. null — не дошла или не разобралась, 'old' — телефон не умеет распаковать: ничего не меняем. */
export async function readCopy(head: CopyHead): Promise<SaveData | null | 'old'> {
  let packed = ''
  for (let i = 0; i < head.n; i++) {
    const r = await cloudRead(partKey(head.slot, i), READ_MS)
    if (!r.ok || !r.value) return null
    packed += r.value
  }
  if (packed.length !== head.size) return null
  if (packed[0] === 'g' && typeof DecompressionStream !== 'function') return 'old'
  try { return readSave(await unpack(packed)) } catch { return null }
}

const newId = (): string => Math.random().toString(36).slice(2, 12)

/** «Включить»: если в облаке чужая копия, сначала спросим, какую оставить. */
export async function turnOn(force = false): Promise<WriteResult> {
  if (!getSave().backup) setBackup({ id: newId() })
  const r = await writeCopy(force)
  if (r === 'other' || r === 'big') setBackup(null)
  if (r === 'fail') later(RETRY_MS)
  state.last = r
  return r
}

/** Убрать все части одного места: считаем их с начала, стираем с конца, чтобы оборванную уборку можно было повторить. */
async function clearSlot(slot: 'a' | 'b'): Promise<boolean> {
  let n = 0
  for (; n < PARTS_MAX; n++) {
    const r = await cloudRead(partKey(slot, n), READ_MS)
    if (!r.ok) return false
    if (!r.value) break
  }
  while (n-- > 0) if (!(await cloudWrite(partKey(slot, n), ''))) return false
  return true
}
/** «Выключить»: свою копию убираем из облака целиком, чужую (с другого телефона) не трогаем.
 *  false — облако не ответило: копия остаётся включённой, можно повторить. */
export const turnOff = (): Promise<boolean> => inTurn(async () => {
  const id = getSave().backup?.id
  if (!id) return true
  const head = await readHead()
  if (head === false) return false
  if (!head || head.id === id) {
    if (head && !(await cloudWrite(HEAD, ''))) return false
    if (!(await clearSlot('a')) || !(await clearSlot('b'))) return false
  }
  setBackup(null)
  state.last = null
  return true
})

export type RestoreResult = 'ok' | 'fail' | /** В облаке уже другая копия: показываем её и спрашиваем снова. */ 'changed' | /** Пока грузилась, здесь играли. */ 'played' | /** Телефон не умеет распаковать. */ 'old'
/** Продолжить с копии. Берём самую свежую запись той же копии. Телефон, который её писал, больше поверх не запишет: номер у копии теперь новый. */
export const restore = (shown: CopyHead, before = getSave()): Promise<RestoreResult> => inTurn(async () => {
  const head = await readHead()
  if (!head) return 'fail'
  if (head.id !== shown.id) { offer = head; return 'changed' }
  const copy = await readCopy(head)
  if (copy === 'old') return 'old'
  if (!copy) return 'fail'
  const now = getSave()
  if ((['days', 'progress', 'training', 'cards', 'capsule', 'probes'] as const).some((k) => now[k] !== before[k])) return 'played'
  // друзья: что решил на этом телефоне — остаётся, и приглашение, по которому сюда пришли, тоже
  const friends = now.friends.on !== null ? now.friends : { ...copy.friends, pending: now.friends.pending }
  // напоминания включены на сервере — переключатель не гасим: выключили через бота — сервер сам поправит
  if (!applyCopy({ ...copy, friends, remind: now.remind || copy.remind, backup: { id: newId() } })) return 'fail'
  offer = null
  state.last = await write(true)
  if (state.last === 'fail') later(RETRY_MS)
  return 'ok'
})

/** «12 дней вызова» */
export const copyDays = (n: number): string => (n > 0 ? `${n} ${plural(n, 'день', 'дня', 'дней')} вызова` : 'вызовов ещё нет')

export const state: { last: WriteResult | null } = { last: null }
let offer: CopyHead | null = null
/** Копия, которую предлагаем вернуть: на этом телефоне игра пустая, а в облаке прогресс есть. */
export const copyOffer = (): CopyHead | null => (offer && isFresh() ? offer : null)
export const dropOffer = (): void => { offer = null }

let timer: ReturnType<typeof setTimeout> | undefined
let redraw = () => {}
const later = (ms: number): void => { timer ??= setTimeout(() => void flush(), ms) }
async function flush(): Promise<void> {
  clearTimeout(timer)
  timer = undefined
  if (!getSave().backup) return
  const was = state.last
  state.last = await writeCopy()
  if (state.last === 'fail' && getSave().backup) later(RETRY_MS)
  if (state.last !== was) redraw()
}

let trying = false
/** Первый вызов пройден — копию включаем сами, один раз: телефон меняют без предупреждения. Выключил сам — больше не включаем.
 *  В облаке уже чужая копия — её не трогаем, на главном экране спросим, какую оставить. */
async function autoCopy(): Promise<void> {
  const s = getSave()
  if (trying || s.backup || s.backupAsked || offer || !hasCloud() || Object.keys(s.days).length === 0) return
  trying = true
  await turnOn()
  trying = false
  redraw()
}

let started = false
/** Запускается, когда Telegram подключён. `changed` — перерисовать экран, если нашлась копия или запись встала. */
export async function startBackup(changed: () => void): Promise<void> {
  if (started || !hasCloud()) return
  started = true
  redraw = changed
  onStored(() => { if (getSave().backup) later(WAIT_MS); else void autoCopy() })
  void autoCopy()
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) void flush() })
  if (getSave().backup) { later(WAIT_MS); return } // в прошлый раз могли закрыть игру раньше, чем копия дописалась
  for (const wait of [0, ...ASK_AGAIN_MS]) {
    if (wait) await new Promise((r) => setTimeout(r, wait))
    if (!isFresh() || getSave().backup) return
    const head = await readHead()
    if (head === false) continue
    if (head && isFresh() && !getSave().backup) { offer = head; changed() }
    return
  }
}
