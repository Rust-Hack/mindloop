import { difficultyLabel } from '../lib/difficulty'
import { useState } from 'react'
import { addDays, dayMonth, daysBetween, plural, weekdayName } from '../lib/dates'
import type { Miss } from '../lib/misses'
import { streakText } from '../lib/score'
import { storageWorks, wasBroken } from '../storage'
import { NEWS, capsuleWaits, dropOld, getFriends, getOld, getProgress, getSave, getStreak, patch, saveLost, TEST, today, yesterdayRecord } from '../state'
import { NEWS_KEY, NEWS_TEXT, hasNews } from '../lib/news'
import { setSoundEnabled } from '../sound'
import { pendingInvite, skipInvite } from '../social'
import { copyDays, copyOffer, dropOffer, restore, state as copyState } from '../backup'
import { hasPlus, plusShown } from '../plus'
import { RESTORED } from '../lib/copyText'
import { Cover } from '../ui/Cover'
import { Icon } from '../ui/Icon'
import { Row, Rows } from '../ui/Rows'
import { WeekDots } from '../ui/WeekDots'
import { CapsuleCard } from './CapsuleCard'
import { FriendsCard } from './FriendsCard'
import { PiggyCard } from './PiggyCard'
import { Summary } from './Summary'
import { ProbeRow, TrainRow } from './TrainCard'

export type Route = 'today' | 'challenge' | 'again' | 'old' | 'capsule' | 'review' | 'path' | 'pilot' | 'about' | 'training' | 'probe' | 'piggy' | 'friends' | 'consent' | 'invite' | 'settings' | 'plus' | 'past' | 'flags'

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
      <path d={on ? 'M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11' : 'M16 9.5l5 5M21 9.5l-5 5'} />
    </svg>
  )
}

export function Today({ go, onReview, fresh = false }: { go: (r: Route) => void; onReview: (m: Miss) => void; /** Вызов только что пройден: итог празднуем один раз. */ fresh?: boolean }) {
  /** Копия из облака грузится: играть пока не даём, иначе ответы пропали бы под ней. */
  const [loading, setLoading] = useState(false)
  const save = getSave()
  const date = today()
  const done = save.days[date]
  const streak = getStreak()
  const saved = getProgress()
  const progress = saved && saved.date === date ? saved : null
  /** Недоигранное старше недели не предлагаем, как и старую капсулу: вернулся после перерыва — начинай с сегодняшнего. */
  const last = getOld()
  const old = last && daysBetween(last.date, date) <= 7 ? last : null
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
        <h1>Mindloop</h1>
        <button className="icon-btn first" onClick={toggleSound} aria-pressed={save.soundOn} aria-label={save.soundOn ? 'Звук включён, выключить' : 'Звук выключен, включить'}>
          <SoundIcon on={save.soundOn} />
        </button>
        <button className="icon-btn" data-testid="settings-open" aria-label="Настройки" onClick={() => go('settings')}><Icon id="settings" /></button>
      </header>

      {storageOff ? <p className="notice" role="alert">Прогресс не сохраняется в этом браузере: закроешь страницу, и серия пропадёт.</p>
        : saveLost() && (
          <div className="notice" role="alert" data-testid="save-lost">
            <p>Телефон не сохранил последнее: закроешь игру, и оно пропадёт. Обычно не хватает места.</p>
            <button className="link" onClick={() => patch({})}>Сохранить ещё раз</button>
          </div>
        )}

      {wasBroken() && Object.keys(save.days).length === 0 && <p className="notice" role="alert" data-testid="save-broken">Прошлое сохранение не прочиталось, поэтому игра началась заново. Старая запись осталась на телефоне.</p>}
      <CopyOffer busy={loading} setBusy={setLoading} />
      {(copyState.last === 'other' || copyState.last === 'big') && (
        <div className="notice" data-testid="copy-stopped">
          <p>{copyState.last === 'big' ? 'Копия прогресса не помещается в облако.' : save.backup ? 'Копия прогресса отсюда больше не пишется: её ведёт другой телефон.' : 'В твоём облаке Telegram уже есть копия с другого телефона. Выбери, какую оставить.'}</p>
          <button className="link" onClick={() => go('settings')}>В настройки</button>
        </div>
      )}

      {done && <Summary day={done} onReview={onReview} onAgain={() => go('again')} quiet={waitsCapsule} fresh={fresh} />}
      {waitsCapsule && <CapsuleCard go={go} playLabel={done ? null : playLabel} />}

      <section className={done || waitsCapsule ? 'hero' : 'hero scene-card'} aria-labelledby="day-title">
        {done ? <h2 id="day-title" className="week-title">Последние семь дней</h2> : (
          <div className="hero-top">
            <div>
              <h2 id="day-title">Вызов дня</h2>
              <p>Три задания и капсула, около 4 минут</p>
              <p className="hint" data-testid="level">Сегодня {weekdayName(date)}, уровень {difficultyLabel(date)}</p>
            </div>
            {!waitsCapsule && <Cover date={date} pose={newbie ? 'hello' : 'hero'} />}
          </div>
        )}
        {newbie ? <p data-testid="first-note">Завтра попробуешь вспомнить значки из капсулы.</p> : (
          <>
            <div className={fresh ? 'fresh' : undefined}><WeekDots today={date} played={played} shields={save.shields} /></div>
            <p className="streak" data-testid="streak">{streakText(streak)}</p>
            {save.shields.includes(addDays(date, -1)) && <p className="hint" data-testid="shield-note">Вчера был пропуск, но щит сохранил серию.</p>}
          </>
        )}
        {!done && waits && <p className="hint" data-testid="yesterday-note">Сначала спрошу вчерашние пять пар: ответ выберешь из вариантов.</p>}
        {!done && !waitsCapsule && (
          <button className="btn play-btn" disabled={loading} onClick={() => go('challenge')}>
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
          <p>Вызов за {dayMonth(old.date)} остался недоигранным. Можно доиграть, но в серию он не пойдёт.</p>
          <div className="link-row">
            <button className="link" onClick={() => go('old')}>Доиграть вне зачёта</button>
            <button className="link" onClick={() => { dropOld(old.date); patch({}) }}>Убрать</button>
          </div>
        </div>
      )}

      {news && <p className="notice" data-testid="friends-notice">{news}</p>}

      {NEWS && hasNews(save, date) && (
        <div className="notice" data-testid="whats-new">
          <p><b>Что нового.</b> {NEWS_TEXT}</p>
          <button className="link" onClick={() => patch({ seenHowTo: { ...save.seenHowTo, [NEWS_KEY]: true } })}>Понятно</button>
        </div>
      )}

      <Rows tiles>
        <TrainRow go={go} />
        <PiggyCard go={go} />
        <FriendsCard go={go} />
        <Row icon="journey" title="Мой путь" sub={streak.best > 0 ? `Лучшая серия: ${streak.best}\u00a0${plural(streak.best, 'день', 'дня', 'дней')}` : 'Результаты по дням'} onClick={() => go('path')} />
        <ProbeRow go={go} />
        {/* первые три вызова ничего не предлагаем: человек ещё не знает, нравится ли ему игра */}
        {plusShown() && (hasPlus() || played.size >= 3) && <Row icon="star" wide title="Mindloop Плюс" sub={hasPlus() ? 'Прошлые вызовы и флаги' : 'Прошлые вызовы, флаги и щит серии'} testId="plus-open" onClick={() => go('plus')} />}
      </Rows>
      <button className="link about-link" onClick={() => go('about')}><Icon id="help" size={20} />Как это работает</button>
    </main>
  )
}

/** Новый телефон, а в облаке лежит копия: предлагаем продолжить с неё. */
function CopyOffer({ busy, setBusy }: { busy: boolean; setBusy: (on: boolean) => void }) {
  const head = copyOffer()
  const [why, setWhy] = useState('')
  if (!head) return null
  const take = async () => {
    setBusy(true)
    const r = await restore(head)
    setBusy(false)
    setWhy(r === 'ok' ? '' : RESTORED[r])
  }
  return (
    <div className="notice" role="status" data-testid="copy-offer">
      <p>{why && `${why} `}В твоём облаке Telegram есть копия прогресса: {dayMonth(head.date)}, {copyDays(head.days)}. Продолжить с неё?</p>
      <div className="link-row">
        <button className="link" disabled={busy} onClick={() => void take()}>{busy ? 'Загружаю…' : 'Продолжить'}</button>
        <button className="link" disabled={busy} onClick={() => { dropOffer(); patch({}) }}>Начать с нуля</button>
      </div>
    </div>
  )
}
