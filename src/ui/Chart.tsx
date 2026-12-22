// График без библиотек: линия доли верных (0–100%) по дням или неделям. Подписи — обычным текстом: в SVG они сжимались бы вместе с рисунком.
import type { Point } from '../lib/series'

export function Chart({ points, title }: { points: Point[]; title: string }) {
  const W = 300, H = 84, L = 6, R = 6, T = 8, B = 8
  const x = (i: number) => (points.length === 1 ? (L + W - R) / 2 : L + ((W - L - R) * i) / (points.length - 1))
  const y = (v: number) => T + (H - T - B) * (1 - v / 100)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ')
  const first = points[0], last = points[points.length - 1]
  return (
    <div className="chart-box">
      <div className="chart-y" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`${title}: ${points.map((p) => `${p.label} ${Math.round(p.value)}%`).join(', ')}`}>
        {[0, 50, 100].map((g) => (
          <line key={g} x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="var(--hint)" strokeOpacity={g === 50 ? 0.25 : 0.4} strokeDasharray={g === 50 ? '3 4' : undefined} />
        ))}
        {points.length > 1 && <path d={`${line} L${x(points.length - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z`} fill="var(--accent)" fillOpacity="0.12" />}
        {points.length > 1 && <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {points.map((p, i) => <circle key={p.label} cx={x(i)} cy={y(p.value)} r={i === points.length - 1 ? 5 : 3} fill="var(--accent)" />)}
      </svg>
      {first && last && <div className="chart-x" aria-hidden="true"><span>{first.label}</span>{points.length > 1 && <span>{last.label}</span>}</div>}
    </div>
  )
}
