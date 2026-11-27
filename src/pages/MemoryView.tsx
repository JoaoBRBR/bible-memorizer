import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db, refLabel, type Attempt } from '../lib/db'

/** Best typing accuracy (%) for a chunk, or null if never played. */
function best(attempts: Attempt[] | undefined, chunkId: string): number | null {
  const scores = (attempts ?? []).filter((a) => a.chunkId === chunkId).map((a) => a.accuracy)
  return scores.length ? Math.round(Math.max(...scores) * 100) : null
}

export default function MemoryView() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const attempts = useLiveQuery(() => db.attempts.where('memoryId').equals(id).toArray(), [id])

  if (memory === undefined) return <p className="text-muted">Loading…</p>
  if (memory === null) return (
    <div className="flex flex-col gap-3"><Link to="/" className="text-blue">← Home</Link><p className="text-red">Memory not found.</p></div>
  )

  const remove = async () => {
    if (!confirm(`Delete "${memory.title}"? This cannot be undone.`)) return
    await db.memories.delete(id)
    navigate('/', { replace: true })
  }
  const total = memory.chunks.reduce((n, c) => n + c.segments.length, 0)

  return (
    <div className="flex flex-col gap-5 pb-10">
      <Link to="/" className="text-blue">← Home</Link>
      <div>
        <h1 className="text-2xl font-black">{memory.title}</h1>
        <p className="text-sm text-muted">{memory.translationName} · {memory.chunks.length} chunk{memory.chunks.length > 1 ? 's' : ''} · {total} verse{total > 1 ? 's' : ''}</p>
      </div>
      <div className="card bg-blue-soft p-3 text-center text-blue">🎮 Pick a chunk and tap “Type it”. More games and reviews are coming.</div>
      {memory.chunks.map((c) => (
        <section key={c.id} className="flex flex-col gap-2">
          <div className="card flex items-center justify-between gap-2 bg-green-soft p-2">
            <h2 className="min-w-0 truncate font-extrabold">{c.title}</h2>
            <div className="flex shrink-0 items-center gap-2">
              {best(attempts, c.id) !== null && <span className="text-sm text-green-dark">🏆 {best(attempts, c.id)}%</span>}
              <Link to={`/memory/${memory.id}/type/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">⌨ Type it</Link>
            </div>
          </div>
          {c.segments.map((s) => (
            <div key={s.id} className="card p-3">
              <sup className="mr-2 font-black text-blue" title={refLabel(memory, s)}>{s.chapter}:{s.verse}</sup>{s.text}
            </div>
          ))}
        </section>
      ))}
      <button className="self-start text-red" onClick={remove}>Delete memory</button>
    </div>
  )
}
