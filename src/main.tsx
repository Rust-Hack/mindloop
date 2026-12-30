import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { reportKaraklikOpen } from './karaklikOpen'
import { initData, initTelegram } from './telegram'
import { NET_MODE, redraw, TAPS, TEST } from './state'
import { guardTaps } from './ui/tap'
import { startBackup } from './backup'
import { Crash } from './ui/Crash'
import { unlockOnFirstTouch } from './sound'
import { adoptFromCloud, captureInvite } from './social'
import { startReminders } from './remind'
import { startPlus } from './plus'
import { startCount } from './count'
import { watchCrashes } from './report'
import { warmMascots } from './mascots'

// Telegram настраиваем в фоне: экран не ждёт скрипт, а в обычном браузере вызов сразу возвращается.
// Приглашение из ссылки запоминаем сразу (оно нужно первому экрану); облако Telegram — после того, как скрипт загрузился.
watchCrashes()
if (TAPS) guardTaps()
captureInvite()
const connected = () => {
  if (NET_MODE === 'real') reportKaraklikOpen(initData())
  captureInvite(); globalThis.dispatchEvent(new Event('mindloop-start')); void adoptFromCloud(); startCount(); void startBackup(redraw); startReminders(); startPlus()
}
if (TEST) { startCount(); void startBackup(redraw); startReminders(); startPlus() }
else void initTelegram(undefined, undefined, connected) // в тестовом режиме (?test=1) Telegram не подключаем
unlockOnFirstTouch()
warmMascots()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash><App /></Crash>
  </StrictMode>,
)
