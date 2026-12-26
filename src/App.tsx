import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentType } from 'react'
import { About } from './screens/About'
import { CapsuleOpen } from './screens/CapsuleOpen'
import { Again } from './screens/Again'
import { Challenge } from './screens/Challenge'
import type { Miss } from './lib/misses'
import type { DayRecord } from './lib/score'
import { LateDay } from './screens/LateDay'
import { Flags } from './screens/Flags'
import { Past } from './screens/Past'
import { Plus } from './screens/Plus'
import { Path } from './screens/Path'
import { Pilot } from './screens/Pilot'
import { Probe } from './screens/Probe'
import { Review } from './screens/Review'
import { Settings } from './screens/Settings'
import { Training } from './screens/Training'
import { Consent } from './screens/Consent'
import { Friends } from './screens/Friends'
import { Invite } from './screens/Invite'
import { Today, type Route } from './screens/Today'
import { getFriends, getOld, getProgress, getSave, getTick, hasConflict, isFresh, patch, refresh, subscribe, TEST, today, WELCOME } from './state'
import { setSoundEnabled } from './sound'
import { sync } from './social'
import { setScreen } from './report'
import { wasBroken } from './storage'
import { haptic, setHapticEnabled, takeLearn } from './telegram'
import { Welcome } from './screens/Welcome'
import { autoRemind, REMIND_NEW } from './remind'
import { NEWS_KEY } from './lib/news'
import { pendingInvite } from './social'
import { copyOffer } from './backup'
import { sfx } from './sound'
import { useBack } from './ui/back'
import { GlyphDefs } from './ui/Glyph'
import { LoadFailed } from './ui/LoadFailed'
import { Head } from './ui/Head'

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
  useBack(Piggy ? null : onExit)
  if (Piggy) return <Piggy onExit={onExit} />
  return (
    <main className="screen">
      <Head label="Копилка" onBack={onExit} />
      {failed ? <LoadFailed tries={tries} onRetry={() => { setFailed(false); setTries(tries + 1) }} /> : <p className="hint">Загружаю…</p>}
    </main>
  )
}

/** Совсем новый игрок: ничего не играл, ни приглашения, ни копии его не ждёт. */
function newcomer(): boolean {
  const s = getSave()
  if (TEST && !WELCOME) return false
  return !s.seenHowTo.welcome && isFresh() && !getProgress() && !getOld() && !pendingInvite() && !copyOffer() && !wasBroken()
}
/** Познакомились: начал с этой версии, поэтому «Что нового» ему уже не нужно. */
const met = () => patch({ seenHowTo: { ...getSave().seenHowTo, welcome: true, ...(isFresh() ? { [NEWS_KEY]: true, [REMIND_NEW]: true } : {}) } })

export default function App() {
  useSyncExternalStore(subscribe, getTick)
  const [route, setRoute] = useState<Route>('today')
  // Дата начатого вызова запоминается на входе: после полуночи он доигрывается под своей датой, а не начинается заново.
  const [challengeDate, setChallengeDate] = useState(today())
  setSoundEnabled(getSave().soundOn)
  setHapticEnabled(getSave().hapticOn)

  // После полуночи по Минску (или когда вернулись в приложение) пересчитываем «сегодня».
  useEffect(() => {
    const t = setInterval(refresh, 60_000)
    const v = () => refresh()
    document.addEventListener('visibilitychange', v)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v) }
  }, [])

  const home = () => setRoute('today')
  // Главный уже открывали по другой причине (приглашение, копия, есть прогресс) — знакомиться потом посреди пути поздно.
  const greeted = route !== 'today' || (TEST && !WELCOME) || getSave().seenHowTo.welcome === true || newcomer()
  useEffect(() => { if (!greeted) met() }, [greeted])
  const [aboutFrom, setAboutFrom] = useState<Route>('today')
  // Каждый вход: если друзья включены — довести до сервера неотправленное (результат, чат). Приглашение само не принимается.
  useEffect(() => { if (getFriends().on === true) void sync() }, [])
  // После вызова всегда итог. Про друзей игра сама не спрашивает: их включают кнопкой, приглашение ждёт на главном экране.
  // Доиграл вчерашний уже после полуночи — на главном экране новый день, поэтому счёт показываем отдельно, один раз.
  const [late, setLate] = useState<{ day: DayRecord; saved: boolean } | null>(null)
  /** Свежий итог: праздник показываем один раз, до первого ухода с экрана. */
  const [fresh, setFresh] = useState('')
  const afterChallenge = (day: DayRecord | null, saved: boolean) => {
    if (day?.date === today()) { setFresh(day.date); sfx('done'); haptic('success') }
    if (getFriends().on === true) void sync()
    if (saved) void autoRemind(true)
    setLate(day && day.date < today() ? { day, saved } : null)
    home()
  }
  /** Какой прошлый вызов сейчас играют. */
  const [past, setPast] = useState('')
  const go = (r: Route) => {
    setFresh('')
    if (r === 'challenge') setChallengeDate(today())
    if (r === 'old') setChallengeDate(getOld()?.date ?? today())
    if (r === 'about') setAboutFrom('today')
    setRoute(r)
  }
  // Ссылка из бота «Учить слова и столицы»: открываем «Копилку», только если игрок ещё на главном экране.
  // Telegram может загрузиться позже — тогда приходит событие; начатое задание оно не прерывает.
  useEffect(() => {
    const learn = () => { if (!takeLearn()) return; if (newcomer()) met(); setRoute((r) => (r === 'today' ? 'piggy' : r)) }
    learn()
    globalThis.addEventListener('mindloop-start', learn)
    return () => globalThis.removeEventListener('mindloop-start', learn)
  }, [])
  // Разбор ошибки открывают с итога, из тренировки и из «Моего пути»; туда же и возвращаемся, на то же место экрана.
  const [miss, setMiss] = useState<{ m: Miss; from: Route; y: number } | null>(null)
  const review = (m: Miss) => { setFresh(''); setMiss({ m, from: route, y: globalThis.scrollY }); setRoute('review') }
  const scrollBack = useRef<number | null>(null)
  const reviewDone = () => { scrollBack.current = miss?.y ?? 0; setRoute(miss?.from ?? 'today') }
  // Новый экран открывается сверху; только из разбора возвращаемся туда, где были.
  useLayoutEffect(() => { globalThis.scrollTo(0, scrollBack.current ?? 0); scrollBack.current = null }, [route, past])
  setScreen(route) // до самого экрана: сломается при открытии — в отчёте будет он, а не прошлый
  let screen
  if (route === 'challenge') screen = <Challenge date={challengeDate} onExit={home} onFinish={afterChallenge} />
  else if (route === 'old') screen = <Challenge date={challengeDate} counted={false} onExit={home} onFinish={home} />
  else if (route === 'again') screen = <Again onExit={home} />
  else if (route === 'plus') screen = <Plus onBack={home} onPast={() => setRoute('past')} onFlags={() => setRoute('flags')} />
  else if (route === 'past' && past) screen = <Again key={past} past={past} onExit={() => setPast('')} />
  else if (route === 'past') screen = <Past onBack={() => setRoute('plus')} onPlay={setPast} />
  else if (route === 'flags') screen = <Flags onExit={() => setRoute('plus')} />
  else if (route === 'capsule') screen = <CapsuleOpen onExit={home} onPlay={getSave().days[today()] ? undefined : () => go('challenge')} />
  else if (route === 'training') screen = <Training onExit={home} onReview={review} />
  else if (route === 'review' && miss) screen = <Review miss={miss.m} back={miss.from === 'training' ? 'К тренировке' : miss.from === 'path' ? 'К моему пути' : 'К итогу'} onExit={reviewDone} />
  else if (route === 'probe') screen = <Probe onExit={home} />
  else if (route === 'piggy') screen = <PiggyLoader onExit={home} />
  else if (route === 'path') screen = <Path onBack={home} onReview={review} />
  else if (route === 'settings') screen = <Settings onBack={home} onPilot={() => setRoute('pilot')} onAbout={() => { setAboutFrom('settings'); setRoute('about') }} />
  else if (route === 'pilot') screen = <Pilot onBack={() => setRoute('settings')} onPlay={home} />
  else if (route === 'consent' || (route === 'friends' && getFriends().on !== true)) screen = <Consent onDone={(on) => setRoute(on ? 'friends' : 'today')} />
  else if (route === 'invite') screen = <Invite onDone={setRoute} />
  else if (route === 'friends') screen = <Friends onBack={home} />
  else if (route === 'about') screen = <About onBack={() => setRoute(aboutFrom)} />
  else if (late) screen = <LateDay day={late.day} saved={late.saved} onHome={() => setLate(null)} />
  else if (newcomer()) screen = <Welcome onPlay={() => { met(); void autoRemind(); go('challenge') }} onLook={() => { met(); void autoRemind() }} />
  else screen = <Today go={go} onReview={review} fresh={fresh === today()} />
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
