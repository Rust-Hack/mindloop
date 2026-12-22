import { rngFor, shuffle } from '../lib/daily'
import { ALL_GLYPHS } from '../lib/glyphs'
import { Mascot, type Pose } from '../Mascot'
import { Glyph } from './Glyph'

/** Герой вызова на главном экране и два значка рядом, каждый день новые. С настоящим набором дня не связаны — подсказки в них нет. */
export function Cover({ date, pose }: { date: string; pose: Pose }) {
  const [a, b] = shuffle(ALL_GLYPHS, rngFor(date, 'cover')) as [string, string]
  return (
    <div className="cover">
      <span className="tile one" aria-hidden="true"><Glyph id={a} size={22} /></span>
      <Mascot pose={pose} size={120} className="float" />
      <span className="tile two" aria-hidden="true"><Glyph id={b} size={22} /></span>
    </div>
  )
}
