import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../lib/db'

export default function Home() {
  const memories = useLiveQuery(() => db.memories.orderBy('updatedAt').reverse().toArray())

  if (memories === undefined) return <p className="text-muted">Loading…</p>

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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">My memories</h1>
        <Link to="/bible" className="btn !px-3 !py-2 !text-xs">+ New</Link>
      </div>
      {memories.map((m) => {
        const verses = m.chunks.reduce((n, c) => n + c.segments.length, 0)
        return (
          <Link key={m.id} to={`/memory/${m.id}`} className="card flex items-center gap-3 p-4">
            <div className="text-3xl">📜</div>
            <div className="min-w-0">
              <div className="truncate font-black">{m.title}</div>
              <div className="text-sm text-muted">{m.chunks.length} chunk{m.chunks.length > 1 ? 's' : ''} · {verses} verse{verses > 1 ? 's' : ''} · {m.translationName}</div>
            </div>
          </Link>
        )
      })}
    </div>
  )
}
