import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Link, useNavigate } from '../lib/nav'
import { getBook, loadTranslation, type Translation } from '../lib/bible'
import { autoBreaks, splitAt } from '../lib/chunking'
import { chunkLabel, saveMemory, selectionToVerses } from '../lib/memory'
import IconPicker from '../components/IconPicker'
import { formatSelection } from '../lib/selection'
import { useT } from '../lib/i18n'
import { useSelection } from '../store'

export default function NewMemory() {
  const { key, refs, clear } = useSelection()
  const [translationId, bookId] = key.split('/')
  const [t, setT] = useState<Translation | null>(null)
  const [error, setError] = useState<string | null>(null)
  const tt = useT()

  useEffect(() => {
    if (!translationId) return
    loadTranslation(translationId).then(setT).catch((e: Error) => setError(e.message))
  }, [translationId])

  if (!refs.length) return <Navigate to="/bible" replace />
  if (error) return <p className="card p-4 text-red">⚠️ {error}</p>
  const book = t && getBook(t, bookId)
  if (!t || !book) return <p className="text-muted">{tt('Loading…')}</p>
  return <Editor t={t} book={book} refs={refs} onSaved={clear} />
}

const TARGET_MIN = 2
const TARGET_MAX = 12

function Editor({ t, book, refs, onSaved }: { t: Translation; book: NonNullable<ReturnType<typeof getBook>>; refs: string[]; onSaved: () => void }) {
  const tt = useT()
  const navigate = useNavigate()
  const verses = useMemo(() => selectionToVerses(book, refs), [book, refs])
  const defaultTitle = formatSelection(book, refs)

  const [title, setTitle] = useState('')
  const [target, setTarget] = useState(5)
  const [breaks, setBreaks] = useState<number[]>(() => autoBreaks(verses, 5))
  const [titles, setTitles] = useState<Record<number, string>>({})
  const [icons, setIcons] = useState<Record<number, string>>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const regroup = (n: number) => { setTarget(n); setBreaks(autoBreaks(verses, n)) }
  const toggleBreak = (i: number) => setBreaks((b) => (b.includes(i) ? b.filter((x) => x !== i) : [...b, i]))

  const groups = splitAt(verses, breaks)
  const starts = [0, ...[...breaks].sort((a, b) => a - b)]

  const save = async () => {
    setSaving(true); setSaveError(null)
    try {
      const id = await saveMemory({ title, t, book, verses, breaks, titles, icons })
      onSaved()
      navigate(`/memory/${id}`, { replace: true })
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : tt('Could not save'))
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5 pb-28">
      <Link to={`/bible/${book.id}`} className="text-blue">← {tt('Back to selection')}</Link>
      <h1 className="text-2xl font-black">{tt('New memory')}</h1>

      <label className="flex flex-col gap-1">
        <span className="text-sm uppercase tracking-widest text-muted">{tt('Name')}</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={defaultTitle} className="card p-3 font-extrabold" />
      </label>

      <div className="card flex items-center justify-between p-3">
        <div>
          <div className="font-black">{tt('Chunks')}</div>
          <div className="text-sm text-muted">{tt(groups.length === 1 ? '{n} chunk' : '{n} chunks', { n: groups.length })} · {tt('about {n} verses each', { n: target })}</div>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-ghost !px-3 !py-1" disabled={target <= TARGET_MIN} onClick={() => regroup(target - 1)} aria-label={tt('Smaller chunks')}>−</button>
          <button className="btn btn-ghost !px-3 !py-1" disabled={target >= TARGET_MAX} onClick={() => regroup(target + 1)} aria-label={tt('Bigger chunks')}>+</button>
        </div>
      </div>
      <p className="-mt-3 text-sm text-muted">{tt('Chunks are suggested automatically. Tap “split” between verses, or “join”, to change them. Give a chunk a name and an emoji if you like.')}</p>

      {groups.map((group, gi) => {
        const start = starts[gi]
        return (
          <section key={start} className="flex flex-col gap-2">
            {gi > 0 && (
              <button className="self-start text-sm text-blue" onClick={() => toggleBreak(start)}>⤒ {tt('Join with previous')}</button>
            )}
            <div className="flex items-center gap-2">
              <IconPicker
                value={icons[start]}
                onChange={(icon) => setIcons((x) => { const next = { ...x }; if (icon) next[start] = icon; else delete next[start]; return next })}
              />
              <input
                value={titles[start] ?? ''}
                onChange={(e) => setTitles((x) => ({ ...x, [start]: e.target.value }))}
                placeholder={chunkLabel(book, group)}
                className="card min-w-0 flex-1 bg-green-soft p-2.5 font-extrabold"
                aria-label={tt('Title of chunk {n}', { n: gi + 1 })}
              />
            </div>
            <ul className="flex flex-col">
              {group.map((v, vi) => (
                <li key={`${v.chapter}:${v.verse}`}>
                  {vi > 0 && (
                    <button className="my-0.5 block w-full text-center text-xs text-muted hover:text-blue" onClick={() => toggleBreak(start + vi)}>✂ {tt('split here')}</button>
                  )}
                  <div className="card p-3"><sup className="mr-2 font-black text-blue">{v.chapter}:{v.verse}</sup>{v.text}</div>
                </li>
              ))}
            </ul>
          </section>
        )
      })}

      <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mx-auto max-w-2xl px-4">
        <div className="card flex items-center justify-between gap-3 bg-surface p-3">
          <div className="min-w-0">
            <div className="truncate font-black">{title.trim() || defaultTitle}</div>
            <div className="text-sm text-red">{saveError ?? ''}</div>
          </div>
          <button className="btn shrink-0" disabled={saving} onClick={save}>{saving ? tt('Saving…') : tt('Save memory')}</button>
        </div>
      </div>
    </div>
  )
}
