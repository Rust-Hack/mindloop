/** Строка, которая раскрывает подробности прямо под собой: стрелка вниз — закрыто, вверх — открыто. */
export function More({ open, onToggle, label, less, testId }: { open: boolean; onToggle: () => void; label: string; less: string; testId?: string }) {
  return (
    <button className="link more-link" data-testid={testId} aria-expanded={open} onClick={onToggle}>
      {open ? less : label}
      <svg width="14" height="9" viewBox="0 0 14 9" aria-hidden="true"><path d={open ? 'M2 7l5-5 5 5' : 'M2 2l5 5 5-5'} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  )
}
