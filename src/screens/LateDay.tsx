import { dayMonth } from '../lib/dates'
import { dayTotal, partsLine, type DayRecord } from '../lib/score'
import { Mascot } from '../Mascot'
import { getSave, today } from '../state'

/** Вызов начали вчера, а доиграли после полуночи: показываем счёт один раз. Сам экран ничего не пишет и не отправляет. */
export function LateDay({ day, saved, onHome }: { day: DayRecord; saved: boolean; onHome: () => void }) {
  const total = dayTotal(day)
  return (
    <main className="screen howto" data-testid="late-day">
      <Mascot pose="hero" size={80} className="mascot-result" />
      <h2>Вызов за {dayMonth(day.date)} завершён</h2>
      {total && <p className="vs"><b>{total.correct} из {total.total}</b></p>}
      <p>{partsLine(day)}</p>
      {!saved && <p className="notice" role="alert">Телефон не сохранил результат: закроешь игру, и он пропадёт.</p>}
      <p className="hint">Уже {dayMonth(today())}. {getSave().days[today()] ? 'Сегодняшний вызов уже пройден.' : 'Сегодняшний вызов ждёт тебя.'}</p>
      <button className="btn" onClick={onHome}>Перейти к сегодняшнему дню</button>
    </main>
  )
}
