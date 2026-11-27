import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import IconPicker from '../components/IconPicker'
import { db, refLabel, type Attempt, type Memory } from '../lib/db'
import { LEVELS } from '../lib/fade'
import { useChunkInfos } from '../lib/learning'
import { useSettings } from '../store'
import MemoryPath from './MemoryPath'
import MemoryRead from './MemoryRead'

/** Best accuracy (%) for a chunk in one game, or null if never played. */
function best(attempts: Attempt[] | undefined, chunkId: string, game: Attempt['game']): number | null {
  const scores = (attempts ?? []).filter((a) => a.chunkId === chunkId && a.game === game).map((a) => a.accuracy)
  return scores.length ? Math.round(Math.max(...scores) * 100) : null
}

type View = 'path' | 'details' | 'read'

const TABS: { id: View; label: string }[] = [
  { id: 'path', label: '🗺️ Path' },
  { id: 'details', label: '📋 Details' },
  { id: 'read', label: '📖 Read' },
]

export default function MemoryView() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const [view, setView] = useState<View>('path')

  if (memory === undefined) return <p className="text-muted">Loading…</p>
  if (memory === null) return (
    <div className="flex flex-col gap-3"><Link to="/" className="text-blue">← Home</Link><p className="text-red">Memory not found.</p></div>
  )

  const total = memory.chunks.reduce((n, c) => n + c.segments.length, 0)

  return (
    <div className="flex flex-col gap-5 pb-10">
      <Link to="/" className="text-blue">← Home</Link>
      <div>
        <h1 className="text-2xl font-black">{memory.title}</h1>
        <p className="text-sm text-muted">{memory.translationName} · {memory.chunks.length} chunk{memory.chunks.length > 1 ? 's' : ''} · {total} verse{total > 1 ? 's' : ''}</p>
      </div>

      <div className="flex rounded-xl border-2 border-line p-0.5 text-center text-sm" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={view === t.id}
            onClick={() => setView(t.id)}
            className={`flex-1 rounded-lg px-3 py-1.5 ${view === t.id ? 'bg-blue text-white' : 'text-muted'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {view === 'path' && <MemoryPath memory={memory} />}
      {view === 'details' && <Details memory={memory} onDeleted={() => navigate('/', { replace: true })} />}
      {view === 'read' && <MemoryRead memory={memory} />}
    </div>
  )
}

function Details({ memory, onDeleted }: { memory: Memory; onDeleted: () => void }) {
  const id = memory.id
  const attempts = useLiveQuery(() => db.attempts.where('memoryId').equals(id).toArray(), [id])
  const progress = useLiveQuery(() => db.progress.where('memoryId').equals(id).toArray(), [id])
  const infos = useChunkInfos(id)
  const fadeVariant = useSettings((s) => s.fadeVariant)

  const setIcon = (chunkId: string, icon: string | undefined) =>
    db.memories.update(id, { chunks: memory.chunks.map((c) => (c.id === chunkId ? { ...c, icon } : c)) })

  const remove = async () => {
    if (!confirm(`Delete "${memory.title}"? This cannot be undone.`)) return
    await db.transaction('rw', [db.memories, db.attempts, db.progress, db.cards, db.coach], async () => {
      await db.memories.delete(id)
      await db.attempts.where('memoryId').equals(id).delete()
      await db.progress.where('memoryId').equals(id).delete()
      await db.cards.where('memoryId').equals(id).delete()
      await db.coach.where('memoryId').equals(id).delete()
    })
    onDeleted()
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="card bg-blue-soft p-3 text-center text-blue">Free play: pick any chunk and any game, whenever you like.</div>
      {memory.chunks.map((c) => {
        const info = infos?.find((i) => i.chunkId === c.id)
        return (
          <section key={c.id} className="flex flex-col gap-2">
            <div className="card flex flex-col gap-2 bg-green-soft p-2">
              <div className="flex items-center gap-2">
                <IconPicker size="sm" value={c.icon} onChange={(icon) => void setIcon(c.id, icon)} />
                <h2 className="min-w-0 flex-1 font-extrabold">{c.title}</h2>
                {info && <span className="shrink-0 text-sm font-black text-green-dark" title="How well this chunk is memorized">{Math.round(info.mastery * 100)}%</span>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/memory/${memory.id}/fade/${c.id}/${fadeVariant}`} className="btn !px-3 !py-1.5 !text-xs">▶ Practice</Link>
                <Link to={`/memory/${memory.id}/order/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🔀 Word order</Link>
                <Link to={`/memory/${memory.id}/letters/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🔤 First letters</Link>
                <Link to={`/memory/${memory.id}/type/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">⌨ Type it</Link>
                <span className="ml-auto flex gap-3 text-sm text-green-dark">
                  <span title="Practice level for this chunk">🌱 Lv {(progress?.find((p) => p.id === `${c.id}:${fadeVariant}`)?.level ?? 0) + 1}/{LEVELS.length}</span>
                  {best(attempts, c.id, 'order') !== null && <span title="Best word-order score">🔀 {best(attempts, c.id, 'order')}%</span>}
                  {best(attempts, c.id, 'letters') !== null && <span title="Best first-letters score">🔤 {best(attempts, c.id, 'letters')}%</span>}
                  {best(attempts, c.id, 'type') !== null && <span title="Best typing score">⌨ {best(attempts, c.id, 'type')}%</span>}
                </span>
              </div>
            </div>
            {c.segments.map((s) => (
              <div key={s.id} className="card p-3">
                <sup className="mr-2 font-black text-blue" title={refLabel(memory, s)}>{s.chapter}:{s.verse}</sup>{s.text}
              </div>
            ))}
          </section>
        )
      })}
      <button className="self-start text-red" onClick={() => void remove()}>Delete memory</button>
    </div>
  )
}
