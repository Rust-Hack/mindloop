import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initTelegram } from './telegram'
import { TEST } from './state'
import { unlockOnFirstTouch } from './sound'

// Telegram настраиваем в фоне: экран не ждёт скрипт, а в обычном браузере вызов сразу возвращается.
if (!TEST) void initTelegram() // в тестовом режиме (?test=1) Telegram не подключаем
unlockOnFirstTouch()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
