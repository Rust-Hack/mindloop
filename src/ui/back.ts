import { useEffect, useRef } from 'react'
import { onBack } from '../telegram'

/** Системная кнопка «Назад» в Telegram делает то же, что кнопка на экране. null — кнопка этому экрану не нужна. */
export function useBack(fn: (() => void) | null): void {
  const ref = useRef(fn)
  useEffect(() => { ref.current = fn })
  const on = fn !== null
  useEffect(() => (on ? onBack(() => ref.current?.()) : undefined), [on])
}
