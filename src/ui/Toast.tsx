/** Короткое сообщение поверх экрана внизу: строки под пальцем не сдвигаются. Через 6 секунд прячется; ссылка остаётся, чтобы её успели скопировать. */
export function Toast({ text, top = false }: { text: string; /** Вверху: внизу экрана важная кнопка. */ top?: boolean }) {
  return <div className={top ? 'toast top' : 'toast'} role="status">{text !== '' && <p key={text} className={text.includes('https://') ? 'stay' : undefined}>{text}</p>}</div>
}
