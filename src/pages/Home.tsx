import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from '../lib/nav'
import InstallCard from '../components/InstallCard'
import SettingsSheet from '../components/SettingsSheet'
import DueForecast from '../components/DueForecast'
import StreakCard from '../components/StreakCard'
import { countToday } from '../lib/daily'
import { db } from '../lib/db'
import { useT } from '../lib/i18n'
import { describePlan, planNext, summarizeInfos, useChunkInfos } from '../lib/learning'
import { useGoalDays } from '../lib/goal'
import { useWeakSpots } from '../lib/weakSpots'
import { computeStreak } from '../lib/streak'
import { useSettings } from '../store'

/** The main screen: your streak, one big Play button, and a way into your memories. */
export default function Home() {
  const t = useT()
  const navigate = useNavigate()
  const infos = useChunkInfos()
  const goalDays = useGoalDays()
  const times = useLiveQuery(() => db.attempts.orderBy('at').keys() as Promise<number[]>)
  const goal = useSettings((s) => s.dailyGoal)
  const cards = useLiveQuery(() => db.cards.toArray())
  const weak = useWeakSpots()
  const [settingsOpen, setSettingsOpen] = useState(false)

  if (infos === undefined || times === undefined) return <p className="text-muted">{t('Loading…')}</p>

  const streak = computeStreak(times, new Date(), goalDays ?? [])
  const plan = planNext(infos)
  const sum = summarizeInfos(infos)
  const today = countToday(times)
  const reached = today >= goal
  const hasMemories = infos.length > 0
  // Verses of chunks that are still locked are not in the coach's queue, so they stay out of the forecast too.
  const lockedChunks = new Set(infos.filter((i) => i.locked).map((i) => i.chunkId))
  const dueTimes = (cards ?? []).filter((c) => !lockedChunks.has(c.chunkId)).map((c) => c.due)

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-black">📖 Memorizer</h1>
        <button
          onClick={() => setSettingsOpen(true)}
          className="card flex h-11 w-11 items-center justify-center text-2xl"
          aria-label={t('Settings')}
        >
          ⚙️
        </button>
      </header>

      <InstallCard />

      <StreakCard streak={streak} todayCount={countToday(times)} goal={goal} />

      {hasMemories ? (
        <>
          <div className="flex flex-col items-center gap-2">
            <button className="btn w-full !py-6 !text-3xl" disabled={!plan} onClick={() => plan && navigate(plan.url)}>
              ▶ {reached ? t('Play more') : t('Play')}
            </button>
            <p className="text-center text-sm text-muted">{describePlan(plan, sum.dueChunks, t)}</p>
            <div className="mt-1 w-full" aria-label={t('Daily goal')}>
              <div className="mb-1 flex justify-between text-sm font-extrabold">
                <span>{reached ? `🎯 ${t('Daily goal reached!')}` : t('Today')}</span>
                <span className={reached ? 'text-green-dark' : 'text-muted'}>{Math.min(today, goal)}/{goal}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-green transition-all" style={{ width: `${Math.min(100, (today / goal) * 100)}%` }} />
              </div>
            </div>
          </div>
          {weak && weak.length > 0 && (
            <Link to="/weak" className="btn btn-blue w-full !py-3.5">🎯 {t('Fix my weak spots')} · {t(weak.length === 1 ? '{n} verse' : '{n} verses', { n: weak.length })}</Link>
          )}
          <DueForecast dueTimes={dueTimes} />
          <Link to="/memories" className="btn btn-blue w-full !py-4 !text-lg">📜 {t('My memories')}</Link>
        </>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="max-w-sm text-muted">{t('Hide the Word in your heart. Pick verses, play, and review a little every day.')}</p>
          <Link to="/ideas" className="btn w-full !py-5 !text-xl">✨ {t('Ideas to start with')}</Link>
          <Link to="/bible" className="btn btn-blue w-full !py-4 !text-lg">＋ {t('Choose myself')}</Link>
        </div>
      )}

      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}
