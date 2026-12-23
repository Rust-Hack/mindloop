import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initTelegram } from './telegram'
import { redraw, TEST } from './state'
import { startBackup } from './backup'
import { Crash } from './ui/Crash'
import { unlockOnFirstTouch } from './sound'
import { adoptFromCloud, captureInvite } from './social'
import { startReminders } from './remind'
import { watchCrashes } from './report'
import { warmMascots } from './mascots'

// Telegram настраиваем в фоне: экран не ждёт скрипт, а в обычном браузере вызов сразу возвращается.
// Приглашение из ссылки запоминаем сразу (оно нужно первому экрану); облако Telegram — после того, как скрипт загрузился.
watchCrashes()
captureInvite()
const connected = () => { captureInvite(); globalThis.dispatchEvent(new Event('mindloop-start')); void adoptFromCloud(); void startBackup(redraw); startReminders() }
if (TEST) { void startBackup(redraw); startReminders() }
else void initTelegram(undefined, undefined, connected) // в тестовом режиме (?test=1) Telegram не подключаем
unlockOnFirstTouch()
warmMascots()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash><App /></Crash>
  </StrictMode>,
)
