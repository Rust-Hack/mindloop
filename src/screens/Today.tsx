import { difficultyLabel } from '../lib/difficulty'
import { dayMonth, weekdayName } from '../lib/dates'
import type { Miss } from '../lib/misses'
import { streakText } from '../lib/score'
import { storageWorks } from '../storage'
import { Mascot } from '../Mascot'
import { capsuleWaits, dropOld, getFriends, getOld, getProgress, getSave, getStreak, patch, saveLost, TEST, today, yesterdayRecord } from '../state'
import { setSoundEnabled } from '../sound'
import { pendingInvite, skipInvite } from '../social'
import { Row, Rows } from '../ui/Rows'
import { WeekDots } from '../ui/WeekDots'
import { CapsuleCard } from './CapsuleCard'
import { FriendsCard } from './FriendsCard'
import { PiggyCard } from './PiggyCard'
import { Summary } from './Summary'
import { ProbeRow, TrainRow } from './TrainCard'

export type Route = 'today' | 'challenge' | 'old' | 'capsule' | 'review' | 'path' | 'pilot' | 'about' | 'training' | 'probe' | 'piggy' | 'friends' | 'consent' | 'invite'

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
      <path d={on ? 'M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11' : 'M16 9.5l5 5M21 9.5l-5 5'} />
    </svg>
  )
}

export function Today({ go, onReview }: { go: (r: Route) => void; onReview: (m: Miss) => void }) {
  const save = getSave()
  const date = today()
  const done = save.days[date]
  const streak = getStreak()
  const saved = getProgress()
  const progress = saved && saved.date === date ? saved : null
  const old = getOld()
  /** Пары, показанные вчера прошлой версией игры: спросим их один раз по-старому. */
  const waits = yesterdayRecord(date)?.memorized === true && !done && (!progress || (progress.hadYesterday && progress.n === 0))
  const played = new Set(Object.keys(save.days))
  const toggleSound = () => { setSoundEnabled(!save.soundOn); patch({ soundOn: !save.soundOn }) }
  const invite = pendingInvite()
  /** Ещё ничего не играл: пустая неделя и «серия 0» ему ни к чему. */
  const newbie = played.size === 0 && !progress && !old && !save.capsule
  const playLabel = progress ? 'Продолжить вызов' : 'Сразу к вызову'
  const storageOff = !TEST && !storageWorks()
  const waitsCapsule = capsuleWaits()
  const news = getFriends().notice

  return (
    <main className="screen today">
      <header className="top">
        <Mascot pose="hero" size={48} className="top-hero" />
        <h1>Mindloop</h1>
        <button className="icon-btn" onClick={toggleSound} aria-pressed={save.soundOn} aria-label={save.soundOn ? 'Звук включён, выключить' : 'Звук выключен, включить'}>
          <SoundIcon on={save.soundOn} />
        </button>
      </header>

      {storageOff ? <p className="notice" role="alert">Прогресс не сохраняется в этом браузере: закроешь страницу, и серия пропадёт.</p>
        : saveLost() && (
          <div className="notice" role="alert" data-testid="save-lost">
            <p>Телефон не сохранил последнее: закроешь игру, и оно пропадёт. Обычно не хватает места.</p>
            <button className="link" onClick={() => patch({})}>Сохранить ещё раз</button>
          </div>
        )}

      {done && <Summary day={done} onReview={onReview} quiet={waitsCapsule} />}
      {waitsCapsule && <CapsuleCard go={go} playLabel={done ? null : playLabel} />}

      <section className="hero" aria-labelledby="day-title">
        <h2 id="day-title">{done ? 'Последние семь дней' : 'Вызов дня'}</h2>
        {!done && <p className="hint">Три задания, около 4 минут</p>}
        <p className="level" data-testid="level">Сегодня: {weekdayName(date)}, {difficultyLabel(date)}</p>
        {newbie ? <p data-testid="first-note">Три задания сегодня. Завтра проверим, что ты запомнишь.</p> : (
          <>
            <WeekDots today={date} played={played} />
            <p className="streak" data-testid="streak">{streakText(streak)}</p>
          </>
        )}
        {!done && waits && <p className="hint" data-testid="yesterday-note">Вчерашние пять пар спрошу первыми, как раньше: выбор из вариантов.</p>}
        {!done && !waitsCapsule && (
          <button className="btn play-btn" onClick={() => go('challenge')}>
            {progress ? 'Продолжить' : old ? 'Играть сегодня' : 'Играть'}
          </button>
        )}
        {!done && progress && <p className="hint">Вызов уже начат: продолжишь с того же места.</p>}
        {!waitsCapsule && <CapsuleCard go={go} playLabel={done ? null : playLabel} />}
      </section>

      {invite && (
        <div className="notice invite-line" data-testid="invite-line">
          <p>Тебя пригласили в друзья</p>
          <div className="link-row">
            <button className="link" onClick={() => go('invite')}>Посмотреть</button>
            <button className="link" onClick={() => skipInvite(invite)}>Не сейчас</button>
          </div>
        </div>
      )}

      {old && (
        <div className="notice old-attempt" data-testid="old-attempt">
          <p>Вызов за {dayMonth(old.date)} остался недоигранным. Доиграть можно вне зачёта: в серию он не пойдёт.</p>
          <div className="link-row">
            <button className="link" onClick={() => go('old')}>Доиграть вне зачёта</button>
            <button className="link" onClick={() => { dropOld(old.date); patch({}) }}>Убрать</button>
          </div>
        </div>
      )}

      {news && <p className="notice" data-testid="friends-notice">{news}</p>}

      <Rows>
        <TrainRow go={go} />
        <PiggyCard go={go} />
        <FriendsCard go={go} />
        <ProbeRow go={go} />
        <Row title="Мой путь" onClick={() => go('path')} />
        <Row title="Как это работает" onClick={() => go('about')} />
      </Rows>
    </main>
  )
}

