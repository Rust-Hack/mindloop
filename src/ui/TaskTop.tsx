import type { ReactNode } from 'react'

/** Верх любого задания: какая попытка и сколько осталось времени. Всегда на одном месте, под полоской шагов. */
export function TaskTop({ n, of, note, timer }: { n: number; of: number; note?: ReactNode; /** Полоска времени: `key` заводит её заново. */ timer?: { on: boolean; ms: number; key: string } }) {
  return (
    <div className="task-top">
      <p className="task-n">{n} из {of}{note && <> · {note}</>}</p>
      {timer && <div key={timer.key} className={`timer ${timer.on ? 'run' : ''}`} style={{ animationDuration: `${timer.ms}ms` }} />}
    </div>
  )
}
