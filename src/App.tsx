import { useEffect, useState, useSyncExternalStore, type ComponentType } from 'react'
import { About } from './screens/About'
import { CapsuleOpen } from './screens/CapsuleOpen'
import { Challenge } from './screens/Challenge'
import type { Miss } from './lib/misses'
import type { DayRecord } from './lib/score'
import { LateDay } from './screens/LateDay'
import { Path } from './screens/Path'
import { Pilot } from './screens/Pilot'
import { Probe } from './screens/Probe'
import { Review } from './screens/Review'
import { Training } from './screens/Training'
import { Consent } from './screens/Consent'
import { Friends } from './screens/Friends'
import { Invite } from './screens/Invite'
import { Today, type Route } from './screens/Today'
import { getFriends, getOld, getSave, getTick, hasConflict, refresh, subscribe, today } from './state'
import { setSoundEnabled } from './sound'
import { sync } from './social'
import { GlyphDefs } from './ui/Glyph'
import { LoadFailed } from './ui/LoadFailed'

/** «Копилка» — отдельным куском сборки: главный экран и вызов дня её не тянут. Нет связи — «Повторить», а не пустой экран. */
function PiggyLoader({ onExit }: { onExit: () => void }) {
  const [Piggy, setPiggy] = useState<ComponentType<{ onExit: () => void }> | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let off = false
    import('./screens/Piggy').then((m) => { if (!off) setPiggy(() => m.Piggy) }, () => { if (!off) setFailed(true) })
    return () => { off = true }
  }, [tries])
  if (Piggy) return <Piggy onExit={onExit} />
  return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={onExit}>Назад</button><span className="bar-label">Копилка</span></header>
      {failed ? <LoadFailed tries={tries} onRetry={() => { setFailed(false); setTries(tries + 1) }} /> : <p className="hint">Загружаю…</p>}
    </main>
  )
}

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
  // Каждый вход: если друзья включены — довести до сервера неотправленное (результат, чат). Приглашение само не принимается.
  useEffect(() => { if (getFriends().on === true) void sync() }, [])
  // После вызова всегда итог. Про друзей игра сама не спрашивает: их включают кнопкой, приглашение ждёт на главном экране.
  // Доиграл вчерашний уже после полуночи — на главном экране новый день, поэтому счёт показываем отдельно, один раз.
  const [late, setLate] = useState<{ day: DayRecord; saved: boolean } | null>(null)
  const afterChallenge = (day: DayRecord | null, saved: boolean) => {
    if (getFriends().on === true) void sync()
    setLate(day && day.date < today() ? { day, saved } : null)
    home()
  }
  const go = (r: Route) => {
    if (r === 'challenge') setChallengeDate(today())
    if (r === 'old') setChallengeDate(getOld()?.date ?? today())
    setRoute(r)
  }
  // Разбор ошибки открывают с итога, из тренировки и из «Моего пути»; выход всегда на главный экран.
  const [miss, setMiss] = useState<Miss | null>(null)
  const review = (m: Miss) => { setMiss(m); setRoute('review') }
  let screen
  if (route === 'challenge') screen = <Challenge date={challengeDate} onExit={home} onFinish={afterChallenge} />
  else if (route === 'old') screen = <Challenge date={challengeDate} counted={false} onExit={home} onFinish={home} />
  else if (route === 'capsule') screen = <CapsuleOpen onExit={home} onPlay={getSave().days[today()] ? undefined : () => go('challenge')} />
  else if (route === 'training') screen = <Training onExit={home} onReview={review} />
  else if (route === 'review' && miss) screen = <Review miss={miss} onExit={home} />
  else if (route === 'probe') screen = <Probe onExit={home} />
  else if (route === 'piggy') screen = <PiggyLoader onExit={home} />
  else if (route === 'path') screen = <Path onBack={home} onReview={review} onPilot={() => setRoute('pilot')} />
  else if (route === 'pilot') screen = <Pilot onBack={() => setRoute('path')} onPlay={home} />
  else if (route === 'consent' || (route === 'friends' && getFriends().on !== true)) screen = <Consent onDone={(on) => setRoute(on ? 'friends' : 'today')} />
  else if (route === 'invite') screen = <Invite onDone={setRoute} />
  else if (route === 'friends') screen = <Friends onBack={home} />
  else if (route === 'about') screen = <About onBack={home} />
  else if (late) screen = <LateDay day={late.day} saved={late.saved} onHome={() => setLate(null)} />
  else screen = <Today go={go} onReview={review} />
  if (hasConflict()) {
    // Другое окно уже записало своё: поверх него не пишем, иначе пропадут его ответы.
    return (
      <main className="screen howto" role="alert" data-testid="conflict">
        <h2>Игра открыта ещё в одном окне</h2>
        <p className="lead small">Там уже есть новые ответы. Обнови данные, чтобы продолжить с них.</p>
        <button className="btn" onClick={() => globalThis.location.reload()}>Обновить</button>
      </main>
    )
  }
  return <><GlyphDefs />{screen}</>
}
