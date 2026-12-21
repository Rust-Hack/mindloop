import { COLOR_HEX, COLOR_PATTERN, SHAPE_PATH, glyphName, parseGlyph, type Shape } from '../lib/glyphs'

/** Один раз на страницу: узоры для значков (на них ссылаются все Glyph). */
export function GlyphDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <pattern id="mlp-diag" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="14" fill="rgba(255,255,255,.7)" /></pattern>
        <pattern id="mlp-dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="3.6" fill="rgba(255,255,255,.8)" /></pattern>
        <pattern id="mlp-lines" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="6" fill="rgba(255,255,255,.7)" /></pattern>
        <pattern id="mlp-cross" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M0 8h16M8 0v16" stroke="rgba(255,255,255,.75)" strokeWidth="3.5" /></pattern>
      </defs>
    </svg>
  )
}

/** Одна форма без цвета: для сборки значка по частям. */
export function ShapeMark({ shape, size = 32 }: { shape: Shape; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path d={SHAPE_PATH[shape]} fill="var(--bg)" stroke="var(--text)" strokeWidth="7" strokeLinejoin="round" />
    </svg>
  )
}

export function Glyph({ id, size = 48 }: { id: string; size?: number }) {
  const { shape, color } = parseGlyph(id)
  const pat = COLOR_PATTERN[color]
  const d = SHAPE_PATH[shape]
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={glyphName(id)}>
      <path d={d} fill={COLOR_HEX[color]} />
      {pat && <path d={d} fill={`url(#${pat})`} />}
      <path d={d} fill="none" stroke="var(--text)" strokeWidth="5" strokeLinejoin="round" />
    </svg>
  )
}
