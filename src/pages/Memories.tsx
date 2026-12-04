import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { Link, useNavigate } from '../lib/nav'
import { db } from '../lib/db'
import { useT } from '../lib/i18n'
import { parseShared } from '../lib/share'
import { describePlan, planNext, summarizeInfos, useChunkInfos } from '../lib/learning'
import { startLabel } from './MemoryPath'

export default function Memories() {
  const t = useT()
  const navigate = useNavigate()
  const memories = useLiveQuery(() => db.memories.orderBy('updatedAt').reverse().toArray())
  const infos = useChunkInfos()
  const fileInput = useRef<HTMLInputElement>(null)
  const [fileError, setFileError] = useState(false)

  // A memory a friend sent as a file: look at it first, nothing is added until you say so.
  const openShared = async (file: File) => {
    try {
      const shared = parseShared(JSON.parse(await file.text()))
      if (!shared) throw new Error('not a share')
      setFileError(false)
      navigate('/import', { state: { shared } })
    } catch { setFileError(true) }
  }

  if (memories === undefined || infos === undefined) return <p className="text-muted">{t('Loading…')}</p>

  if (!memories.length) {
    return (
      <div className="flex flex-col items-center gap-6 pt-10 text-center">
        <div className="text-7xl">📖</div>
        <h1 className="text-3xl font-black">Memorizer</h1>
        <p className="max-w-sm text-muted">{t('Hide the Word in your heart. Pick verses, play, and review a little every day.')}</p>
        <Link to="/ideas" className="btn">✨ {t('Ideas to start with')}</Link>
        <Link to="/bible" className="btn btn-blue">{t('Choose myself')}</Link>
      </div>
    )
  }

  const plan = planNext(infos)
  const all = summarizeInfos(infos)
  const label = t(startLabel(plan?.reason, infos.some((i) => i.learned)))

  return (
    <div className="flex flex-col gap-5">
      <div className="card flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <div className="text-4xl">{plan?.reason === 'due' ? '🔔' : plan?.reason === 'new' ? '🌱' : '💪'}</div>
          <div className="min-w-0">
            <div className="text-lg font-black">{plan?.reason === 'due' ? t('Time to review') : plan?.reason === 'new' ? t('Ready to learn') : t('All caught up')}</div>
            <div className="truncate text-sm text-muted">{describePlan(plan, all.dueChunks, t)}</div>
          </div>
        </div>
        <button className="btn !py-3.5 !text-lg" disabled={!plan} onClick={() => plan && navigate(plan.url)}>▶ {label}</button>
      </div>

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">{t('My memories')}</h1>
        <Link to="/bible" className="btn !px-3 !py-2 !text-xs">{t('+ New')}</Link>
      </div>
      {memories.map((m) => {
        const mine = infos.filter((i) => i.memoryId === m.id)
        const s = summarizeInfos(mine)
        return (
          <Link key={m.id} to={`/memory/${m.id}`} className="card flex items-center gap-3 p-4">
            <div className="text-3xl">📜</div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-black">{m.title}</div>
              <div className="text-sm text-muted">
                {t(m.chunks.length === 1 ? '{n} chunk' : '{n} chunks', { n: m.chunks.length })} · {t(s.verses === 1 ? '{n} verse' : '{n} verses', { n: s.verses })} · {m.translationName}
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-green" style={{ width: `${Math.round(s.mastery * 100)}%` }} />
              </div>
            </div>
            {s.dueChunks > 0 && <span className="shrink-0 rounded-full bg-red px-2 py-0.5 text-xs font-black text-white" title={t('Chunks due for review')}>{t('{n} due', { n: s.dueChunks })}</span>}
          </Link>
        )
      })}
      <div className="flex flex-col items-center gap-1">
        <Link to="/ideas" className="text-sm text-muted underline">✨ {t('Looking for ideas? See suggestions')}</Link>
        <button className="text-sm text-muted underline" onClick={() => fileInput.current?.click()}>📥 {t('Add a memory a friend sent as a file')}</button>
        <input ref={fileInput} type="file" accept=".json,application/json" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void openShared(f) }} />
        {fileError && <p role="status" className="text-sm text-red">{t('This file is not a Memorizer memory, or it is damaged.')}</p>}
      </div>
    </div>
  )
}
