import { Mascot } from '../Mascot'
import { willRemind } from '../remind'
import { Ring } from './BlinkTask'
import { Glyph } from '../ui/Glyph'

/** Первое знакомство: один экран, один раз. Дальше сразу вызов или главный экран. */
export function Welcome({ onPlay, onLook }: { onPlay: () => void; onLook: () => void }) {
  return (
    <main className="screen welcome" data-testid="welcome">
      <div className="welcome-hero"><Mascot pose="hello" size={200} /></div>
      <h1>Привет! Это Mindloop</h1>
      <p className="lead">Игра на память и внимание. Каждый день новый вызов, около 4 минут.</p>
      <ul className="welcome-steps">
        <li><span className="tile"><Glyph id="star-orange" size={32} /></span>Запомни места</li>
        <li><span className="tile"><Ring gap={0} size={32} /></span>Поймай вспышку</li>
        <li><span className="tile"><b>7+5</b></span>Посчитай в уме</li>
      </ul>
      <p className="hint">А ещё спрячешь три значка в капсулу. Завтра попробуешь их вспомнить.{willRemind() && ' Бот напомнит вечером, выключить это можно в «Настройках».'}</p>
      <div className="foot">
        <button className="btn" onClick={onPlay}>Начать вызов</button>
        <button className="btn secondary" onClick={onLook}>Сначала осмотреться</button>
      </div>
    </main>
  )
}
