// Значки для заданий: форма × цвет. Рисуются кодом (SVG), своя графика без чужих картинок.

export const SHAPES = ['circle', 'square', 'triangle', 'diamond', 'star', 'hexagon'] as const
export const COLORS = ['red', 'blue', 'green', 'orange', 'purple'] as const
export type Shape = (typeof SHAPES)[number]
export type Color = (typeof COLORS)[number]

export const COLOR_HEX: Record<Color, string> = { red: '#d9363e', blue: '#3b7be6', green: '#25a85e', orange: '#ee8f1a', purple: '#9d57e0' }
/** Узор поверх цвета: значки различаются не только цветом (для людей с нарушением цветоощущения). */
export const COLOR_PATTERN: Record<Color, string | null> = { red: null, blue: 'mlp-diag', green: 'mlp-dots', orange: 'mlp-lines', purple: 'mlp-cross' }

const SHAPE_NAME: Record<Shape, { n: string; f: boolean }> = {
  circle: { n: 'круг', f: false },
  square: { n: 'квадрат', f: false },
  triangle: { n: 'треугольник', f: false },
  diamond: { n: 'ромб', f: false },
  star: { n: 'звезда', f: true },
  hexagon: { n: 'шестиугольник', f: false },
}
const COLOR_NAME: Record<Color, [string, string]> = {
  red: ['красный', 'красная'],
  blue: ['синий', 'синяя'],
  green: ['зелёный', 'зелёная'],
  orange: ['оранжевый', 'оранжевая'],
  purple: ['фиолетовый', 'фиолетовая'],
}

export const shapeName = (s: Shape): string => SHAPE_NAME[s].n
export const colorName = (c: Color): string => COLOR_NAME[c][0]

export const ALL_GLYPHS: string[] = SHAPES.flatMap((s) => COLORS.map((c) => `${s}-${c}`))

export function parseGlyph(id: string): { shape: Shape; color: Color } {
  const [s, c] = id.split('-') as [Shape, Color]
  return { shape: s, color: c }
}

export function glyphName(id: string): string {
  const { shape, color } = parseGlyph(id)
  const sh = SHAPE_NAME[shape]
  return `${COLOR_NAME[color][sh.f ? 1 : 0]} ${sh.n}`
}

/** Контур в рамке 0..100. */
export const SHAPE_PATH: Record<Shape, string> = {
  circle: 'M50 10a40 40 0 1 0 0.01 0z',
  square: 'M15 15h70v70h-70z',
  triangle: 'M50 10L92 88H8z',
  diamond: 'M50 6L92 50L50 94L8 50z',
  star: 'M50 6l13 29 31 3-23 21 7 31-28-16-28 16 7-31-23-21 31-3z',
  hexagon: 'M27 10h46l25 40-25 40h-46l-25-40z',
}
