import { useRef, useState } from 'react'
import type { Item } from '../../lib/deck'
import type { Dir } from '../../lib/piggy'
import { lessonAgain } from '../../state'
import { Mascot } from '../../Mascot'
import { Bar } from '../../ui/Bar'
import { useBack } from '../../ui/back'
import { Ask } from './Ask'

/** Повтор по желанию: без вариантов и без зачёта, сколько угодно раз. Сроки, ступени и счётчики дня не меняются. */
export function Practice({ day, list, items, onExit }: { day: string; list: { item: Item; dir: Dir }[]; items: Record<Item['set'], Item[]>; onExit: () => void }) {
  const [i, setI] = useState(0)
  const [right, setRight] = useState(0)
  const at = useRef(0)
  const over = i >= list.length
  useBack(over ? onExit : null)
  if (over) {
    return (
      <main className="screen piggy" data-testid="piggy-practice-done">
        <section className="result-card">
          <Mascot pose={right > 0 ? 'wink' : 'oops'} size={80} className="mascot-result" />
          <h2>Сам вспомнил {right} из {list.length}</h2>
          <p className="hint small">Это повтор для себя: сроки карточек прежние.</p>
        </section>
        <button className="btn" onClick={onExit}>Готово</button>
        <button className="btn secondary" data-testid="piggy-again" onClick={() => { setRight(0); at.current = 0; setI(0) }}>Ещё раз</button>
      </main>
    )
  }
  const { item, dir } = list[i] as { item: Item; dir: Dir }
  return (
    <main className="screen piggy-play" data-testid="piggy-practice">
      <Bar back label="Без зачёта" steps={list.length} current={i} onExit={onExit} what="повтора" note="Это повтор для себя: сроки карточек он не меняет." />
      <Ask
        key={i} item={item} dir={dir} items={items[item.set]} label={`Вопрос ${i + 1} из ${list.length}`} choice={null}
        onDone={(x) => {
          if (at.current !== i) return
          at.current = i + 1
          if (x === 'self') setRight(right + 1)
          lessonAgain(item.id, x === 'self', day)
          setI(i + 1)
        }}
      />
    </main>
  )
}
