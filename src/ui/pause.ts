// Пауза заданий на время: открыто окно «Выйти?» или игру свернули — время стоит, условие спрятано, остаток не теряется.
// Держит паузу шапка задания (ui/Bar.tsx), слушают таймеры заданий (useCountdown).
import { useEffect, useRef, useSyncExternalStore } from 'react'

let holds = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))

/** Поставить паузу. Возвращает «отпустить» (повторный вызов ничего не делает). */
export function hold(): () => void {
  let on = true
  holds++
  emit()
  return () => {
    if (!on) return
    on = false
    holds--
    emit()
  }
}

export const isPaused = (): boolean => holds > 0
export const usePaused = (): boolean => useSyncExternalStore(subscribe, isPaused)

/** Таймер с паузой: пока `active`, через `ms` зовёт `onEnd`. На паузе стоит и потом досчитывает остаток.
 *  Новый `key` (номер раунда, шаг показа) заводит его заново. */
export function useCountdown(active: boolean, ms: number, key: string | number, onEnd: () => void): void {
  const paused = usePaused()
  const left = useRef(ms)
  const end = useRef(onEnd)
  useEffect(() => { end.current = onEnd })
  useEffect(() => { left.current = ms }, [active, ms, key])
  useEffect(() => {
    if (!active || paused) return
    const t0 = performance.now()
    const t = setTimeout(() => end.current(), left.current)
    return () => {
      clearTimeout(t)
      left.current = Math.max(0, left.current - (performance.now() - t0))
    }
  }, [active, paused, ms, key])
}
