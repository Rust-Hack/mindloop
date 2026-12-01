import { longDate } from '../lib/dates'
import { dayCounts, learnedCount, nextDueDate, unseenOf } from '../lib/piggy'
import { getSave, today } from '../state'
import { cardsWord } from './cards-text'
import type { Route } from './Today'

/** Карточка «Копилка» на главном экране: сколько карточек ждёт сегодня и сколько выучено. Данные наборов не грузит. */
export function PiggyCard({ go }: { go: (r: Route) => void }) {
  const save = getSave()
  const date = today()
  const sets = save.piggy.sets
  const c = dayCounts(save.cards, save.piggy, date, unseenOf(save.cards))
  const total = c.reviews + c.news
  const next = nextDueDate(save.cards, sets, date)
  const learned = learnedCount(save.cards)
  const line = sets.length === 0 ? 'Выбери набор: слова или страны'
    : total > 0 ? `Ждёт ${total} ${cardsWord(total)}`
    : next ? `На сегодня всё. Дальше — ${longDate(next).replace(/,.*/, '')}` : 'На сегодня всё'
  return (
    <section className="train-card tile piggy-card" data-testid="piggy-card-home" aria-labelledby="piggy-title">
      <h2 id="piggy-title">Копилка</h2>
      <p className="when" data-testid="piggy-home-line">{line}</p>
      <p className="hint small" data-testid="piggy-home-learned">Выучено: {learned}</p>
      <button className="btn" data-testid="piggy-open" onClick={() => go('piggy')}>{sets.length === 0 ? 'Выбрать набор' : total > 0 ? 'Учить' : 'Открыть'}</button>
    </section>
  )
}
