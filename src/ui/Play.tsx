import type { ReactNode } from 'react'
import { usePaused } from './pause'

/** Экран задания: на паузе условие спрятано, а полоска времени стоит (стили — по data-paused). */
export function Play({ children, ...rest }: { children: ReactNode; 'data-testid'?: string; 'data-task'?: string }) {
  const paused = usePaused()
  return <main className="screen play" data-paused={paused ? '1' : undefined} {...rest}>{children}</main>
}
