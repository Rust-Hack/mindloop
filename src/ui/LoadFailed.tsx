/** Часть игры не загрузилась (нет связи или вышла новая версия). Ответы уже сохранены: можно повторить или выйти. */
export function LoadFailed({ tries, onRetry }: { tries: number; onRetry: () => void }) {
  // Со второй неудачи открываем страницу заново: так подхватывается и новая версия игры.
  const again = tries >= 1
  return (
    <div className="load-failed" role="alert" data-testid="load-failed">
      <p><b>Не загрузилось</b></p>
      <p>Проверь связь. Ответы сохранены, ошибкой это не считается.</p>
      <button className="btn" onClick={() => (again ? globalThis.location.reload() : onRetry())}>{again ? 'Открыть игру заново' : 'Повторить'}</button>
    </div>
  )
}
