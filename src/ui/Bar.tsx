import { useEffect, useState } from 'react'
import { useBack } from './back'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { hold } from './pause'

/** Шапка задания: «Выйти» (с подтверждением), подпись шага и полоска шагов вызова.
 *  Пока окно открыто, задание на паузе. `timed` — задание на время: если игру свернули, ждёт кнопки «Продолжить». */
export function Bar({ label, steps, current, onExit, what = 'вызова', note = 'Прогресс сохранится: сегодня продолжишь с этого места. Уже данные ответы не изменить.', timed = false, awayNote = 'Время стояло, пока тебя не было.', finish, title, pause = false }: { /** Свой заголовок окна выхода. */ title?: string; /** Кнопка «Пауза» в шапке. */ pause?: boolean; label: string; steps: number; current: number; onExit: () => void; what?: string; note?: string; timed?: boolean; awayNote?: string; finish?: { label: string; onClick: () => void } | undefined }) {
  const [open, setOpen] = useState<'exit' | 'away' | 'pause' | null>(null)
  useBack(() => setOpen(open ? null : 'exit')) // системная «Назад» в Telegram открывает и закрывает окно выхода
  useEffect(() => (open ? hold() : undefined), [open])
  useEffect(() => {
    if (!timed) return
    const v = () => { if (document.visibilityState === 'hidden') setOpen((o) => o ?? 'away') }
    v()
    document.addEventListener('visibilitychange', v)
    return () => document.removeEventListener('visibilitychange', v)
  }, [timed])
  return (
    <>
      <header className="bar">
        <button className="icon-btn" aria-label="Выйти" onClick={() => setOpen('exit')}><Icon id="close" /></button>
        <span className="bar-label" role="heading" aria-level={1}>{label}</span>
        {pause && <button className="icon-btn bar-pause" aria-label="Пауза" onClick={() => setOpen('pause')}><Icon id="pause" /></button>}
      </header>
      <ol className="steps" aria-label={`Шаг ${current + 1} из ${steps}`}>
        {Array.from({ length: steps }, (_, i) => <li key={i} className={i < current ? 'done' : i === current ? 'now' : ''} />)}
      </ol>
      {open && (
        <Modal onClose={() => setOpen(null)} testId={open === 'exit' ? 'exit-dialog' : 'pause-dialog'}>
            <h2 id="exit-title">{open === 'exit' ? (title ?? `Выйти из ${what}?`) : 'Пауза'}</h2>
            <p>{open === 'exit' ? note : open === 'pause' ? 'Время стоит, условие спрятано.' : awayNote}</p>
            {open === 'exit' ? (
              <>
                <button className="btn" onClick={onExit}>Выйти</button>
                <button className="btn secondary" onClick={() => setOpen(null)}>Остаться</button>
                {finish && <button className="link" onClick={() => { finish.onClick(); setOpen(null) }}>{finish.label}</button>}
              </>
            ) : (
              <>
                <button className="btn" onClick={() => setOpen(null)}>Продолжить</button>
                <button className="btn secondary" onClick={onExit}>Выйти</button>
              </>
            )}
        </Modal>
      )}
    </>
  )
}
