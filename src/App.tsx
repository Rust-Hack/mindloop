import { useEffect, useState, useSyncExternalStore } from 'react'
import { About } from './screens/About'
import { Challenge } from './screens/Challenge'
import { Path } from './screens/Path'
import { Probe } from './screens/Probe'
import { Training } from './screens/Training'
import { Today, type Route } from './screens/Today'
import { getSave, getTick, refresh, subscribe, today } from './state'
import { setSoundEnabled } from './sound'
import { GlyphDefs } from './ui/Glyph'

export default function App() {
  useSyncExternalStore(subscribe, getTick)
  const [route, setRoute] = useState<Route>('today')
  // Дата начатого вызова запоминается на входе: после полуночи он доигрывается под своей датой, а не начинается заново.
  const [challengeDate, setChallengeDate] = useState(today())
  setSoundEnabled(getSave().soundOn)

  // После полуночи по Минску (или когда вернулись в приложение) пересчитываем «сегодня».
  useEffect(() => {
    const t = setInterval(refresh, 60_000)
    const v = () => refresh()
    document.addEventListener('visibilitychange', v)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v) }
  }, [])

  const home = () => setRoute('today')
  const go = (r: Route, date?: string) => {
    if (r === 'challenge') setChallengeDate(date ?? today())
    setRoute(r)
  }
  let screen
  if (route === 'challenge') screen = <Challenge date={challengeDate} onExit={home} onFinish={home} />
  else if (route === 'training') screen = <Training onExit={home} />
  else if (route === 'probe') screen = <Probe onExit={home} />
  else if (route === 'path') screen = <Path onBack={home} />
  else if (route === 'about') screen = <About onBack={home} />
  else screen = <Today go={go} />
  return <><GlyphDefs />{screen}</>
}
