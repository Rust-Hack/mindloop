import { Component, type ReactNode } from 'react'
import { Mascot } from '../Mascot'
import { reportError } from '../report'

/** Сбой на экране: вместо пустоты — понятные слова и кнопка. Ответы пишутся сразу, поэтому к этому моменту они уже сохранены. */
export class Crash extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  override componentDidCatch(e: unknown) { reportError(e) }
  static getDerivedStateFromError() { return { failed: true } }
  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="screen howto" role="alert" data-testid="crash">
        <Mascot pose="oops" size={120} />
        <h2>Экран сломался</h2>
        <p className="lead small">Это ошибка игры, а не твоя. Ответы, которые ты уже дал, сохранены.</p>
        <button className="btn" onClick={() => globalThis.location.reload()}>Открыть заново</button>
      </main>
    )
  }
}
