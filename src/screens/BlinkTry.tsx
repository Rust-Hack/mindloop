import { useState } from 'react'
import { BlinkTask } from './BlinkTask'

/** Проба «Где мигнуло»: две медленные попытки. В зачёт не входит и нигде не хранится. */
export function BlinkTry({ onOk }: { onOk: () => void }) {
  const [n, setN] = useState(0)
  const [right, setRight] = useState(0)
  const [over, setOver] = useState(false)
  return (
    <main className="screen play" data-testid="blink-try">
      <p className="eyebrow">Проба, без зачёта</p>
      {over ? (
        <div className="task center blink-try-end">
          <h2>{right === 2 ? 'Отлично, всё верно!' : 'Нужны оба: знак и место'}</h2>
          <p>Дальше вспышка короче.</p>
          <button className="btn" onClick={onOk}>Начать</button>
          <button className="link" onClick={() => { setN(n + 1); setRight(0); setOver(false) }}>Ещё раз</button>
        </div>
      ) : (
        <>
          <BlinkTask key={n} date={`проба${n}`} level={2} rounds={2} slowMs={1200} startAt={0} onAnswer={(ok) => { if (ok) setRight((x) => x + 1) }} onDone={() => setOver(true)} />
          <button className="link" onClick={onOk}>Пропустить пробу</button>
        </>
      )}
    </main>
  )
}
