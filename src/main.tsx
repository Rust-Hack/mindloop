import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initTelegram } from './telegram'
import { TEST } from './state'
import { unlockOnFirstTouch } from './sound'
import { adoptFromCloud, captureInvite } from './social'

// Telegram настраиваем в фоне: экран не ждёт скрипт, а в обычном браузере вызов сразу возвращается.
// Приглашение из ссылки запоминаем сразу (оно нужно первому экрану); облако Telegram — после того, как скрипт загрузился.
captureInvite()
if (!TEST) void initTelegram().then(() => { captureInvite(); globalThis.dispatchEvent(new Event('mindloop-start')); return adoptFromCloud() }) // в тестовом режиме (?test=1) Telegram не подключаем
unlockOnFirstTouch()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
