import { useBack } from './back'

/** Шапка обычного экрана: кнопка возврата и подпись. Системная «Назад» в Telegram делает то же самое. */
export function Head({ label, onBack, text = 'Назад' }: { label: string; onBack: () => void; text?: string }) {
  useBack(onBack)
  return <header className="bar"><button className="link" onClick={onBack}>{text}</button><span className="bar-label">{label}</span></header>
}
