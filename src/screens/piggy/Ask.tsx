import { useRef, useState } from 'react'
import { mixUp, pairOf, promptOf, type Item } from '../../lib/deck'
import type { First, Open } from '../../lib/lesson'
import type { ChoiceQuestion, Dir } from '../../lib/piggy'
import { feedback } from '../../ui/feedback'
import { Context, Extra, Face, Flag } from './Face'

interface Props {
  item: Item
  dir: Dir
  /** «Вопрос 1 из 2». */
  label: string
  note?: string
  /** Варианты по просьбе. null — честного выбора нет или это повтор. */
  choice: ChoiceQuestion | null
  items: Item[]
  /** Вопрос уже был открыт до выхода из игры. */
  opened?: Open | undefined
  onOpen?: (how: Open) => void
  /** Ответ известен: пишем сразу, ещё до «Дальше». */
  onMark?: (x: First) => void
  onDone: (x: First) => void
}

/** Вопрос без зачёта: сначала ответ про себя, потом «Показать ответ» или варианты. Одно нажатие — один переход. */
export function Ask({ item, dir, label, note, choice, items, opened, onOpen, onMark, onDone }: Props) {
  const [how, setHow] = useState<Open | null>(opened === 'opts' && !choice ? 'shown' : (opened ?? null))
  const [picked, setPicked] = useState<number | null>(null)
  const sent = useRef(false)
  const open = (x: Open) => { setHow(x); onOpen?.(x) }
  const done = (x: First) => { if (sent.current) return; sent.current = true; onDone(x) }
  const chosen = useRef(false)
  const choose = (k: number) => {
    if (chosen.current || !choice) return
    chosen.current = true
    const ok = k === choice.correct
    feedback(ok)
    setPicked(k)
    onMark?.(ok ? 'pick' : 'miss')
  }
  const wrong = picked !== null && choice ? mixUp(choice.options[picked] as string, dir, items) : ''
  const right = picked !== null && picked === choice?.correct
  return (
    <section className="pcard" data-testid="piggy-ask" data-id={item.id} data-how={how ?? 'closed'}>
      <span className="eyebrow">{label}</span>
      {note && <p className="hint small">{note}</p>}
      <p className="pprompt" data-testid="piggy-prompt">{promptOf(item, dir)}</p>
      <Face item={item} dir={dir} back={false} />
      <Context item={item} dir={dir} />
      {how === null && (
        <>
          <p className="hint small">Сначала ответь про себя.</p>
          <div className="pact">
          <button className="btn" data-testid="piggy-show" onClick={() => open('shown')}>Показать ответ</button>
          {choice && <button className="link" data-testid="piggy-variants" onClick={() => open('opts')}>Дай варианты</button>}
          </div>
        </>
      )}
      {how === 'shown' && (
        <>
          <div className="pdivider" />
          <Face item={item} dir={dir} back />
          <Extra item={item} />
          <p className="hint small">Получилось вспомнить до подсказки?</p>
          <div className="pbuttons two">
            <button className="btn secondary outlined" data-testid="piggy-notyet" onClick={() => done('miss')}>Пока нет</button>
            <button className="btn" data-testid="piggy-self" onClick={() => done('self')}>Вспомнил сам</button>
          </div>
        </>
      )}
      {how === 'opts' && choice && (
        <>
          <ul className="popts" data-testid="piggy-options">
            {choice.options.map((o, k) => (
              <li key={o}><button className={`opt ${picked === null ? '' : k === choice.correct ? 'good' : k === picked ? 'bad' : ''}`} disabled={picked !== null} onClick={() => choose(k)}>{o}</button></li>
            ))}
          </ul>
          {picked !== null && (
            <>
              <p className="hint small" role="status">{right ? 'Верно. Ты узнал ответ из вариантов.' : <><b>{pairOf(item)}</b> — верный ответ. {wrong && `А ${wrong} `}Скоро к ней вернёмся.</>}</p>
              <Extra item={item} />
              {item.iso && dir === 'rev' && <Flag iso={item.iso} />}
              <div className={`pbuttons ${right ? 'two' : ''}`}>
                {right && <button className="btn secondary outlined" data-testid="piggy-guess" onClick={() => done('guess')}>Угадал</button>}
                <button className="btn" data-testid="piggy-next" onClick={() => done(right ? 'pick' : 'miss')}>Дальше</button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}
