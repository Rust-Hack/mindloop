import { useLayoutEffect, useRef } from 'react'

/** Следующий шаг внутри того же экрана открывается сверху, а не там, где остановилась прокрутка прошлого.
 *  Первый показ не трогаем: за него отвечает App (из разбора ошибки возвращаемся на то же место). */
export function useTop(step: string): void {
  const was = useRef(step)
  useLayoutEffect(() => {
    if (was.current === step) return
    was.current = step
    globalThis.scrollTo(0, 0)
  }, [step])
}
