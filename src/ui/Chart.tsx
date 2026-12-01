// График без библиотек: линия доли верных (0–100%) по дням или неделям.
import type { Point } from '../lib/series'

export function Chart({ points, title }: { points: Point[]; title: string }) {
  const W = 300, H = 84, L = 8, R = 8, T = 8, B = 8
  const x = (i: number) => (points.length === 1 ? (L + W - R) / 2 : L + ((W - L - R) * i) / (points.length - 1))
  const y = (v: number) => T + (H - T - B) * (1 - v / 100)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`${title}: ${points.map((p) => `${p.label} ${Math.round(p.value)}%`).join(', ')}`}>
      {[0, 50, 100].map((g) => (
        <line key={g} x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="var(--hint)" strokeOpacity={g === 50 ? 0.25 : 0.5} strokeDasharray={g === 50 ? '3 4' : undefined} />
      ))}
      {points.length > 1 && <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
      {points.map((p, i) => <circle key={p.label} cx={x(i)} cy={y(p.value)} r="3.5" fill="var(--accent)" />)}
    </svg>
  )
}
