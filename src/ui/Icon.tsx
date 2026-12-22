/** Значки разделов: одна толщина линии, цвет берут у текста вокруг. */
const PATHS = {
  training: <path d="M3 12h4l3-7 4 14 3-7h4" />,
  cards: <><rect x="7" y="6" width="13" height="14" rx="2" /><path d="M4 16V4a1 1 0 0 1 1-1h11M10 11h7m-7 4h5" /></>,
  friends: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2" /></>,
  journey: <path d="M4 4v16h16M8 15l4-4 3 2 5-6" />,
  measure: <><circle cx="12" cy="13" r="8" /><path d="M9 2h6m-3 3V2m0 7v4l3 2" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  pause: <path d="M9 5v14M15 5v14" />,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3h.01" /></>,
  settings: <><path d="M4 7h9m5 0h2M4 17h2m5 0h9" /><circle cx="15.5" cy="7" r="2.5" /><circle cx="8.5" cy="17" r="2.5" /></>,
} as const
export type IconId = keyof typeof PATHS

export function Icon({ id, size = 24 }: { id: IconId; size?: number }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[id]}</svg>
}
