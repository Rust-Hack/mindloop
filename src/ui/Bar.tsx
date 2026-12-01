import { useState } from 'react'

/** Шапка задания: «Выйти» (с подтверждением), подпись шага и полоска шагов вызова. */
export function Bar({ label, steps, current, onExit, what = 'вызова', note = 'Прогресс сохранится, продолжишь с этого места. Уже данные ответы не изменить.' }: { label: string; steps: number; current: number; onExit: () => void; what?: string; note?: string }) {
  const [ask, setAsk] = useState(false)
  return (
    <>
      <header className="bar">
        <button className="link" onClick={() => setAsk(true)}>Выйти</button>
        <span className="bar-label">{label}</span>
      </header>
      <ol className="steps" aria-label={`Шаг ${current + 1} из ${steps}`}>
        {Array.from({ length: steps }, (_, i) => <li key={i} className={i < current ? 'done' : i === current ? 'now' : ''} />)}
      </ol>
      {ask && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="exit-title" data-testid="exit-dialog">
          <div className="modal-card">
            <h2 id="exit-title">Выйти из {what}?</h2>
            <p>{note}</p>
            <button className="btn" onClick={onExit}>Выйти</button>
            <button className="btn secondary" onClick={() => setAsk(false)}>Остаться</button>
          </div>
        </div>
      )}
    </>
  )
}
