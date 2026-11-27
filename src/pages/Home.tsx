import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { db } from '../lib/db'
import { describePlan, planNext, summarizeInfos, useChunkInfos } from '../lib/learning'
import { startLabel } from './MemoryPath'

export default function Home() {
  const navigate = useNavigate()
  const memories = useLiveQuery(() => db.memories.orderBy('updatedAt').reverse().toArray())
  const infos = useChunkInfos()

  if (memories === undefined || infos === undefined) return <p className="text-muted">Loading…</p>

  if (!memories.length) {
    return (
      <div className="flex flex-col items-center gap-6 pt-10 text-center">
        <div className="text-7xl">📖</div>
        <h1 className="text-3xl font-black">Memorizer</h1>
        <p className="max-w-sm text-muted">Hide the Word in your heart. Pick verses, play, and review a little every day.</p>
        <Link to="/bible" className="btn">Start a memory</Link>
      </div>
    )
  }

  const plan = planNext(infos)
  const all = summarizeInfos(infos)
  const label = startLabel(plan?.reason, infos.some((i) => i.learned))

  return (
    <div className="flex flex-col gap-5">
      <div className="card flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <div className="text-4xl">{plan?.reason === 'due' ? '🔔' : plan?.reason === 'new' ? '🌱' : '💪'}</div>
          <div className="min-w-0">
            <div className="text-lg font-black">{plan?.reason === 'due' ? 'Time to review' : plan?.reason === 'new' ? 'Ready to learn' : 'All caught up'}</div>
            <div className="truncate text-sm text-muted">{describePlan(plan, all.dueChunks)}</div>
          </div>
        </div>
        <button className="btn !py-3.5 !text-lg" disabled={!plan} onClick={() => plan && navigate(plan.url)}>▶ {label}</button>
      </div>

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">My memories</h1>
        <Link to="/bible" className="btn !px-3 !py-2 !text-xs">+ New</Link>
      </div>
      {memories.map((m) => {
        const mine = infos.filter((i) => i.memoryId === m.id)
        const s = summarizeInfos(mine)
        return (
          <Link key={m.id} to={`/memory/${m.id}`} className="card flex items-center gap-3 p-4">
            <div className="text-3xl">📜</div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-black">{m.title}</div>
              <div className="text-sm text-muted">{m.chunks.length} chunk{m.chunks.length > 1 ? 's' : ''} · {s.verses} verse{s.verses > 1 ? 's' : ''} · {m.translationName}</div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-green" style={{ width: `${Math.round(s.mastery * 100)}%` }} />
              </div>
            </div>
            {s.dueChunks > 0 && <span className="shrink-0 rounded-full bg-red px-2 py-0.5 text-xs font-black text-white" title="Chunks due for review">{s.dueChunks} due</span>}
          </Link>
        )
      })}
    </div>
  )
}
