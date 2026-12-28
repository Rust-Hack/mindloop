import { useEffect, useRef, useState } from 'react'
import { flagEmoji, flagsWork, loadDeck, type Item } from '../lib/deck'
import { flagQuestion, nextRound } from '../lib/flags'
import { poseFor } from '../lib/score'
import { Mascot } from '../Mascot'
import { Bar } from '../ui/Bar'
import { feedback } from '../ui/feedback'
import { Head } from '../ui/Head'
import { LoadFailed } from '../ui/LoadFailed'

/** «Флаги»: 10 флагов, страну выбираешь из четырёх. Нигде не хранится. */
export function Flags({ onExit }: { onExit: () => void }) {
  const [items, setItems] = useState<Item[] | null>(null)
  const [round, setRound] = useState<Item[]>([])
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [missed, setMissed] = useState<Item[]>([])
  const seen = useRef(new Set<string>())
  const start = (all: Item[], again: Item[]) => {
    const r = nextRound(all, seen.current, again)
    for (const x of r) seen.current.add(x.id)
    setRound(r); setI(0); setPicked(null); setMissed([])
  }
  useEffect(() => {
    let off = false
    loadDeck('countries').then((d) => { if (!off) { setItems(d.items); start(d.items, []) } }, () => { if (!off) setFailed(true) })
    return () => { off = true }
  }, [tries])

  if (!flagsWork()) return <main className="screen"><Head label="Флаги" onBack={onExit} /><p className="notice" data-testid="flags-none">Это устройство не умеет показывать флаги. Открой игру на телефоне.</p></main>
  if (!items) return <main className="screen"><Head label="Флаги" onBack={onExit} />{failed ? <LoadFailed tries={tries} onRetry={() => { setFailed(false); setTries(tries + 1) }} /> : <p className="hint">Загружаю…</p>}</main>

  const it = round[i]
  if (!it) {
    const ok = round.length - missed.length
    return (
      <main className="screen" data-testid="flags-done">
        <Head label="Флаги" onBack={onExit} />
        <section className="result-card scene-card">
          <Mascot pose={poseFor(ok / round.length) ?? 'wink'} size={112} className="mascot-result" />
          <h2>Верно {ok} из {round.length}</h2>
          <p className="vs">{missed.length === 0 ? 'Все флаги угаданы.' : 'Нажми «Ещё 10 флагов» — начнём с тех, где была ошибка.'}</p>
        </section>
        {missed.length > 0 && <ul className="chips" data-testid="flags-missed">{missed.map((m) => <li key={m.id}>{flagEmoji(m.iso ?? '')} <b>{m.a}</b></li>)}</ul>}
        <div className="foot">
          <button className="btn" data-testid="flags-again" onClick={() => start(items, missed)}>Ещё 10 флагов</button>
          <button className="btn secondary" onClick={onExit}>Готово</button>
        </div>
      </main>
    )
  }
  const q = flagQuestion(it, items, `flags:${it.id}`)
  const choose = (k: number) => {
    if (picked !== null) return
    feedback(k === q.correct)
    setPicked(k)
    if (k !== q.correct) setMissed([...missed, it])
  }
  return (
    <main className="screen">
      <Bar label={`Флаг ${i + 1} из ${round.length}`} steps={round.length} current={i} onExit={onExit} title="Выйти?" note="Этот круг не сохранится." />
      <section className="pcard flag-card" data-testid="flag-card" data-iso={it.iso}>
        <p className="pprompt">Чей это флаг?</p>
        <div className="flag-big" role="img" aria-label="Флаг страны">{flagEmoji(it.iso ?? '')}</div>
        <ul className="popts" data-testid="flag-options">
          {q.options.map((o, k) => <li key={o}><button className={`opt ${picked === null ? '' : k === q.correct ? 'good' : k === picked ? 'bad' : ''}`} disabled={picked !== null} onClick={() => choose(k)}>{o}</button></li>)}
        </ul>
        <button className="btn" data-testid="flag-next" style={{ visibility: picked === null ? 'hidden' : 'visible' }} onClick={() => { setPicked(null); setI(i + 1) }}>Дальше</button>
      </section>
    </main>
  )
}
