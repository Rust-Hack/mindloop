import { dayMonth } from '../lib/dates'
import type { DayRecord } from '../lib/score'
import { Mascot } from '../Mascot'
import { getSave, today } from '../state'
import { DayResult } from '../ui/DayResult'

/** Вызов начали вчера, а доиграли после полуночи: показываем счёт один раз. Сам экран ничего не пишет и не отправляет. */
export function LateDay({ day, saved, onHome }: { day: DayRecord; saved: boolean; onHome: () => void }) {
  return (
    <main className="screen howto" data-testid="late-day">
      <Mascot pose="wink" size={112} className="mascot-result" />
      <h2>Вызов за {dayMonth(day.date)} завершён</h2>
      <DayResult day={day} />
      {!saved && <p className="notice" role="alert">Телефон не сохранил результат: закроешь игру, и он пропадёт.</p>}
      <p className="hint">Уже {dayMonth(today())}. {getSave().days[today()] ? 'Сегодняшний вызов уже пройден.' : 'Сегодняшний вызов ждёт тебя.'}</p>
      <div className="foot"><button className="btn" onClick={onHome}>Перейти к сегодняшнему дню</button></div>
    </main>
  )
}
