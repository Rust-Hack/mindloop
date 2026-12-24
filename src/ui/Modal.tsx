import { useEffect, useRef, type ReactNode } from 'react'
import { useBack } from './back'

/** Окно поверх экрана: клавиша Tab ходит только по его кнопкам, Escape закрывает, после закрытия выбор возвращается туда, где был. */
export function Modal({ onClose, testId, children }: { onClose: () => void; testId: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  useBack(onClose) // системная «Назад» закрывает окно, а не экран под ним
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    const buttons = () => [...(box.current?.querySelectorAll<HTMLElement>('button:not(:disabled), textarea') ?? [])]
    box.current?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close.current(); return }
      if (e.key !== 'Tab') return
      const all = buttons()
      const i = all.indexOf(document.activeElement as HTMLElement)
      const to = e.shiftKey ? (i <= 0 ? all.length - 1 : i - 1) : i === all.length - 1 ? 0 : i + 1
      e.preventDefault()
      all[to]?.focus()
    }
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('keydown', key); back?.focus?.({ preventScroll: true }) }
  }, [])
  // Клавиатура на айфоне ложится поверх страницы: поднимаем окно в видимую часть, чтобы кнопки под ней не прятались.
  useEffect(() => {
    const vv = window.visualViewport
    const el = box.current?.parentElement
    if (!vv || !el) return
    const fit = () => {
      const under = vv.scale > 1.01 ? 0 : Math.round(window.innerHeight - vv.height - vv.offsetTop)
      el.style.setProperty('padding-bottom', under > 80 ? `${under + 12}px` : '')
      el.style.setProperty('padding-top', under > 80 ? `${Math.round(vv.offsetTop) + 12}px` : '')
    }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit) }
  }, [])
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="exit-title" data-testid={testId}>
      <div className="modal-card" ref={box} tabIndex={-1}>{children}</div>
    </div>
  )
}
