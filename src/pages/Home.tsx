import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import SettingsSheet from '../components/SettingsSheet'
import StreakCard from '../components/StreakCard'
import { db } from '../lib/db'
import { useT } from '../lib/i18n'
import { describePlan, planNext, summarizeInfos, useChunkInfos } from '../lib/learning'
import { computeStreak } from '../lib/streak'

/** The main screen: your streak, one big Play button, and a way into your memories. */
export default function Home() {
  const t = useT()
  const navigate = useNavigate()
  const infos = useChunkInfos()
  const times = useLiveQuery(() => db.attempts.orderBy('at').keys() as Promise<number[]>)
  const [settingsOpen, setSettingsOpen] = useState(false)

  if (infos === undefined || times === undefined) return <p className="text-muted">{t('Loading…')}</p>

  const streak = computeStreak(times)
  const plan = planNext(infos)
  const sum = summarizeInfos(infos)
  const hasMemories = infos.length > 0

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

      <StreakCard streak={streak} />

      {hasMemories ? (
        <>
          <div className="flex flex-col items-center gap-2">
            <button className="btn w-full !py-6 !text-3xl" disabled={!plan} onClick={() => plan && navigate(plan.url)}>
              ▶ {t('Play')}
            </button>
            <p className="text-center text-sm text-muted">{describePlan(plan, sum.dueChunks, t)}</p>
          </div>
          <Link to="/memories" className="btn btn-blue w-full !py-4 !text-lg">📜 {t('My memories')}</Link>
        </>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="max-w-sm text-muted">{t('Hide the Word in your heart. Pick verses, play, and review a little every day.')}</p>
          <Link to="/bible" className="btn w-full !py-5 !text-xl">＋ {t('Add your first memory')}</Link>
        </div>
      )}

      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}
