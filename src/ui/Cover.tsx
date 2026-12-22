import { rngFor, shuffle } from '../lib/daily'
import { ALL_GLYPHS } from '../lib/glyphs'
import { Glyph } from './Glyph'

/** Картинка вызова на главном экране: маленькое поле с тремя значками, каждый день новое. С настоящим набором дня не связана — подсказки в ней нет. */
export function Cover({ date }: { date: string }) {
  const r = rngFor(date, 'cover')
  const spots = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8], r).slice(0, 3)
  const glyphs = shuffle(ALL_GLYPHS, r)
  return (
    <span className="cover" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => <i key={i}>{spots.includes(i) && <Glyph id={glyphs[spots.indexOf(i)] as string} size={20} />}</i>)}
    </span>
  )
}
