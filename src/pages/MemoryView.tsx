import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import IconPicker from '../components/IconPicker'
import VerseEditor from '../components/VerseEditor'
import { db, refLabel, type Attempt, type Memory } from '../lib/db'
import { isEdited } from '../lib/edit'
import { LEVELS } from '../lib/fade'
import { useT } from '../lib/i18n'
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

const TABS: { id: View; icon: string; label: string }[] = [
  { id: 'path', icon: '🗺️', label: 'Path' },
  { id: 'details', icon: '📋', label: 'Details' },
  { id: 'read', icon: '📖', label: 'Read' },
]

export default function MemoryView() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const [view, setView] = useState<View>('path')

  if (memory === undefined) return <p className="text-muted">{t('Loading…')}</p>
  if (memory === null) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Memory not found.')}</p></div>
  )

  const total = memory.chunks.reduce((n, c) => n + c.segments.length, 0)

  return (
    <div className="flex flex-col gap-5 pb-10">
      <Link to="/memories" className="text-blue">← {t('My memories')}</Link>
      <div>
        <h1 className="text-2xl font-black">{memory.title}</h1>
        <p className="text-sm text-muted">{memory.translationName} · {t(memory.chunks.length === 1 ? '{n} chunk' : '{n} chunks', { n: memory.chunks.length })} · {t(total === 1 ? '{n} verse' : '{n} verses', { n: total })}</p>
      </div>

      <div className="flex rounded-xl border-2 border-line p-0.5 text-center text-sm" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={view === tab.id}
            onClick={() => setView(tab.id)}
            className={`flex-1 rounded-lg px-3 py-1.5 ${view === tab.id ? 'bg-blue text-white' : 'text-muted'}`}
          >
            {tab.icon} {t(tab.label)}
          </button>
        ))}
      </div>

      {view === 'path' && <MemoryPath memory={memory} />}
      {view === 'details' && <Details memory={memory} onDeleted={() => navigate('/memories', { replace: true })} />}
      {view === 'read' && <MemoryRead memory={memory} />}
    </div>
  )
}

function Details({ memory, onDeleted }: { memory: Memory; onDeleted: () => void }) {
  const t = useT()
  const id = memory.id
  const attempts = useLiveQuery(() => db.attempts.where('memoryId').equals(id).toArray(), [id])
  const progress = useLiveQuery(() => db.progress.where('memoryId').equals(id).toArray(), [id])
  const infos = useChunkInfos(id)
  const fadeVariant = useSettings((s) => s.fadeVariant)
  const [editing, setEditing] = useState<string | null>(null)
  const editingSeg = memory.chunks.flatMap((c) => c.segments).find((s) => s.id === editing)

  const setIcon = (chunkId: string, icon: string | undefined) =>
    db.memories.update(id, { chunks: memory.chunks.map((c) => (c.id === chunkId ? { ...c, icon } : c)) })

  const remove = async () => {
    if (!confirm(t('Delete "{title}"? This cannot be undone.', { title: memory.title }))) return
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
      <div className="card bg-blue-soft p-3 text-center text-blue">{t('Free play: pick any chunk and any game, whenever you like.')}</div>
      {memory.chunks.map((c) => {
        const info = infos?.find((i) => i.chunkId === c.id)
        return (
          <section key={c.id} className="flex flex-col gap-2">
            <div className="card flex flex-col gap-2 bg-green-soft p-2">
              <div className="flex items-center gap-2">
                <IconPicker size="sm" value={c.icon} onChange={(icon) => void setIcon(c.id, icon)} />
                <h2 className="min-w-0 flex-1 font-extrabold">{c.title}</h2>
                {info && <span className="shrink-0 text-sm font-black text-green-dark" title={t('How well this chunk is memorized')}>{Math.round(info.mastery * 100)}%</span>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/memory/${memory.id}/fade/${c.id}/${fadeVariant}`} className="btn !px-3 !py-1.5 !text-xs">▶ {t('Practice')}</Link>
                <Link to={`/memory/${memory.id}/order/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🔀 {t('Word order')}</Link>
                <Link to={`/memory/${memory.id}/letters/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🔤 {t('First letters')}</Link>
                <Link to={`/memory/${memory.id}/type/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">⌨ {t('Type it')}</Link>
                <span className="ml-auto flex gap-3 text-sm text-green-dark">
                  <span title={t('Practice level for this chunk')}>🌱 {t('Lv')} {(progress?.find((p) => p.id === `${c.id}:${fadeVariant}`)?.level ?? 0) + 1}/{LEVELS.length}</span>
                  {best(attempts, c.id, 'order') !== null && <span title={t('Best word-order score')}>🔀 {best(attempts, c.id, 'order')}%</span>}
                  {best(attempts, c.id, 'letters') !== null && <span title={t('Best first-letters score')}>🔤 {best(attempts, c.id, 'letters')}%</span>}
                  {best(attempts, c.id, 'type') !== null && <span title={t('Best typing score')}>⌨ {best(attempts, c.id, 'type')}%</span>}
                </span>
              </div>
            </div>
            {c.segments.map((s) => (
              <div key={s.id} className="card flex items-start gap-2 p-3">
                <p className="min-w-0 flex-1">
                  <sup className="mr-2 font-black text-blue" title={refLabel(memory, s)}>{s.chapter}:{s.verse}</sup>
                  {isEdited(s) && <span className="mr-1 text-gold" title={s.source ? t('Edited · from {name}', { name: s.source }) : t('Edited')} aria-label={t('Edited')}>✎</span>}
                  {s.text}
                </p>
                <button className="shrink-0 rounded-lg p-1 text-lg text-muted active:bg-line" onClick={() => setEditing(s.id)} aria-label={t('Edit verse')} title={t('Edit verse')}>✏️</button>
              </div>
            ))}
          </section>
        )
      })}
      <button className="self-start text-red" onClick={() => void remove()}>{t('Delete memory')}</button>
      {editingSeg && <VerseEditor key={editingSeg.id} memory={memory} seg={editingSeg} onClose={() => setEditing(null)} />}
    </div>
  )
}
