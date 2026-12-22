import type { ReactNode } from 'react'
import { Icon, type IconId } from './Icon'

/** Разделы: вся строка или плитка — одна кнопка. Яркая кнопка на экране при этом остаётся одна. */
export function Rows({ children, tiles = false }: { children: ReactNode; /** Плитками по две в ряд, со значками. */ tiles?: boolean }) {
  return <ul className={tiles ? 'tiles' : 'nav-rows'}>{children}</ul>
}
export function Row({ title, sub, subId, onClick, id, testId, icon, wide = false }: { title: string; sub?: ReactNode; subId?: string; onClick: () => void; /** Метка строки и самой кнопки — для проверок. */ id?: string; testId?: string; icon?: IconId; /** Плитка во всю ширину. */ wide?: boolean }) {
  return (
    <li data-testid={id} className={wide ? 'wide' : undefined}>
      <button className="nav-row" data-testid={testId} onClick={onClick}>
        {icon && <Icon id={icon} />}
        <span className="nav-text"><b>{title}</b>{sub && <span className="nav-sub" data-testid={subId}>{sub}</span>}</span>
        <svg className="chev" width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="M2 2l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    </li>
  )
}
