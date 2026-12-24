import { useBack } from './back'
import { Icon } from './Icon'

/** Шапка обычного экрана: стрелка или крестик и название. Системная «Назад» в Telegram делает то же самое. */
export function Head({ label, onBack, text = 'Назад' }: { label: string; onBack: () => void; text?: string }) {
  useBack(onBack)
  return <header className="bar"><button className="icon-btn" aria-label={text} onClick={onBack}><Icon id={text === 'Выйти' ? 'close' : 'back'} /></button><span className="bar-label" role="heading" aria-level={1}>{label}</span></header>
}
