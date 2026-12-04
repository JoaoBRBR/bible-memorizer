import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Link, useNavigate } from '../lib/nav'
import StreakCard from '../components/StreakCard'
import { countToday } from '../lib/daily'
import { db } from '../lib/db'
import { useT } from '../lib/i18n'
import { loadChunkInfos, loadPlan, planNext } from '../lib/learning'
import { playSound } from '../lib/sound'
import { useGoalDays } from '../lib/goal'
import { computeStreak } from '../lib/streak'
import { useSettings } from '../store'

/** Shown once, right after the game that completes the daily goal. Playing on is optional. */
export default function DailyDone() {
  const t = useT()
  const navigate = useNavigate()
  const memoryId = useSearchParams()[0].get('m')
  useEffect(() => { playSound('goal') }, [])
  const goalDays = useGoalDays()
  const goal = useSettings((s) => s.dailyGoal)
  const times = useLiveQuery(() => db.attempts.orderBy('at').keys() as Promise<number[]>)
  if (times === undefined) return <p className="text-muted">{t('Loading…')}</p>

  const more = async () => {
    const plan = memoryId ? await loadPlan(memoryId) : planNext(await loadChunkInfos())
    navigate(plan ? plan.url : '/')
  }

  return (
    <div className="flex flex-col items-center gap-6 pt-6 text-center">
      <div className="text-8xl" aria-hidden>🎯</div>
      <div>
        <h1 className="text-3xl font-black">{t('Daily goal reached!')}</h1>
        <p className="mt-2 text-muted">{t('Well done! You finished {n} games today.', { n: countToday(times) })}</p>
        <p className="text-sm text-muted">{t('That is enough for today. Come back tomorrow!')}</p>
      </div>
      <div className="w-full text-left"><StreakCard streak={computeStreak(times, new Date(), goalDays ?? [])} todayCount={countToday(times)} goal={goal} /></div>
      <div className="flex w-full flex-col gap-3">
        <Link to="/" className="btn w-full !py-4 !text-lg">{t('Home')}</Link>
        <button className="btn btn-ghost w-full" onClick={() => void more()}>{t('Keep going')}</button>
      </div>
    </div>
  )
}
