import type { CSSProperties, ReactNode } from 'react'
import { Mascot, type Pose } from '../Mascot'
import { Glyph } from './Glyph'

/** Глубокая бирюзовая сцена с героем: для входа, капсулы, итога и начала разделов. На поле задания её не ставим. */
export function Scene({ pose, title, titleId, children, className = '' }: { pose: Pose; title: ReactNode; titleId?: string; children?: ReactNode; className?: string }) {
  return (
    <section className={`scene-card banner ${className}`}>
      <div className="banner-text"><h2 id={titleId}>{title}</h2>{children}</div>
      <Mascot pose={pose} size={104} className="banner-hero" />
    </section>
  )
}

/** Капсула: стеклянная колба с двумя крышками. Внутри — знак вопроса, собранный значок или пусто. */
export function CapsuleArt({ glyph, children }: { glyph?: string; children?: ReactNode }) {
  return (
    <div className={`capsule-art ${glyph ? 'full' : ''}`}>
      <i aria-hidden="true" /><span className="glass">{glyph ? <Glyph id={glyph} size={80} /> : children}</span><i aria-hidden="true" />
    </div>
  )
}

/** Праздник на свежем итоге: шестнадцать частиц один раз. При «меньше движения» не показывается. */
export function Burst() {
  return <span className="burst" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ '--a': `${i * 22.5}deg`, '--d': `${64 + (i % 3) * 22}px` } as CSSProperties} />)}</span>
}
