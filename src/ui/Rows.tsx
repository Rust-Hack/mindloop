import type { ReactNode } from 'react'

/** Список разделов: вся строка — одна кнопка. Яркая кнопка на экране при этом остаётся одна. */
export function Rows({ children }: { children: ReactNode }) {
  return <ul className="nav-rows">{children}</ul>
}
export function Row({ title, sub, subId, onClick, id, testId }: { title: string; sub?: ReactNode; subId?: string; onClick: () => void; /** Метка строки и самой кнопки — для проверок. */ id?: string; testId?: string }) {
  return (
    <li data-testid={id}>
      <button className="nav-row" data-testid={testId} onClick={onClick}>
        <span className="nav-text"><b>{title}</b>{sub && <span className="nav-sub" data-testid={subId}>{sub}</span>}</span>
        <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="M2 2l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    </li>
  )
}
