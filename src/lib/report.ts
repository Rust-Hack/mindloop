// Что уходит с сообщением об ошибке: текст, место в коде, экран и версия. Адреса чистим: в них Telegram кладёт данные игрока.
export const NOTE_MAX = 500

export function cleanError(x: unknown): string {
  const e = x instanceof Error ? x : null
  const head = e ? `${e.name}: ${e.message}` : typeof x === 'string' ? x : 'неизвестная ошибка'
  const stack = (e?.stack ?? '').split('\n').filter((l) => /:\d+:\d+/.test(l)).slice(0, 4).map((l) => l.trim())
  return [head, ...stack].join('\n').replace(/[?#][^\s:)]*/g, '').replace(/https?:\/\/[^\s)]*\//g, '').replace(/\d{7,}/g, 'N').slice(0, 900)
}
/** Обрыв связи и старая вкладка после обновления — не ошибки игры, о них игра говорит сама. */
export const worthSending = (text: string): boolean => !/failed to fetch|load failed|networkerror|importing a module|dynamically imported|aborterror|resizeobserver|^script error/i.test(text)
