import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import VerseWords from '../components/VerseWords'
import { addSuggestion, suggestionRef } from '../lib/addSuggestion'
import { loadIndex, loadTranslation, type Translation, type TranslationInfo } from '../lib/bible'
import { db, newId } from '../lib/db'
import { useT } from '../lib/i18n'
import { LEVELS, suggestionChunks, suggestionsOf, verseCount, type Level, type Suggestion } from '../lib/suggestions'
import { useSettings } from '../store'

const HEADING: Record<Level, { icon: string; title: string }> = {
  easy: { icon: '🟢', title: 'Short and easy' },
  medium: { icon: '🟡', title: 'A few verses' },
  hard: { icon: '🔴', title: 'Long and harder' },
}

/** Ready-made starting points: pick one, see it, add it. Portuguese texts for now. */
export default function Suggestions() {
  const t = useT()
  const { translationId, setTranslationId } = useSettings()
  const [infos, setInfos] = useState<TranslationInfo[]>([])
  const [tr, setTr] = useState<Translation | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<Suggestion | null>(null)
  const added = useLiveQuery(async () => new Map((await db.memories.toArray()).filter((m) => m.suggestionId).map((m) => [m.suggestionId!, m.id])))

  useEffect(() => {
    loadIndex().then((list) => {
      setInfos(list)
      if (list.length && !list.some((i) => i.id === translationId)) setTranslationId(list[0].id)
    }).catch((e: Error) => setError(e.message))
  }, [translationId, setTranslationId])

  useEffect(() => {
    if (!translationId) return
    let alive = true
    loadTranslation(translationId).then((x) => alive && setTr(x)).catch((e: Error) => alive && setError(e.message))
    return () => { alive = false }
  }, [translationId])

  if (error) return <p className="card p-4 text-red">⚠️ {error}</p>

  return (
    <div className="flex flex-col gap-5 pb-8">
      <Link to="/" className="text-blue">← {t('Home')}</Link>
      <div>
        <h1 className="text-2xl font-black">✨ {t('Ideas to start with')}</h1>
        <p className="text-sm text-muted">{t('Passages worth knowing by heart, already split into chunks with names and emojis. Pick one, take a look, and add it.')}</p>
      </div>
      {infos.length > 1 && (
        <select value={translationId ?? ''} onChange={(e) => setTranslationId(e.target.value)} className="card w-full bg-surface p-3 font-extrabold" aria-label={t('Translation')}>
          {infos.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      )}
      {!tr ? <p className="text-muted">{t('Loading…')}</p> : LEVELS.map((level) => (
        <section key={level} className="flex flex-col gap-2">
          <h2 className="text-sm uppercase tracking-widest text-muted">{HEADING[level].icon} {t(HEADING[level].title)}</h2>
          {level === 'hard' && <p className="card bg-blue-soft p-3 text-sm text-blue">{t('Longer passages take weeks of daily practice. If you are new, start with a short one.')}</p>}
          {suggestionsOf(level).map((s) => {
            const book = tr.books.find((b) => b.id === s.bookId)
            if (!book) return null
            return (
              <button key={s.id} onClick={() => setOpen(s)} className="card flex items-center gap-3 p-3 text-left active:translate-y-0.5">
                <span className="text-3xl" aria-hidden>{s.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-black">{s.title}</span>
                  <span className="block text-sm text-muted">{suggestionRef(s, book.name)} · {t(verseCount(s) === 1 ? '{n} verse' : '{n} verses', { n: verseCount(s) })}</span>
                </span>
                {added?.has(s.id) && <span className="shrink-0 rounded-full bg-green-soft px-2 py-0.5 text-xs font-black text-green-dark">✓ {t('Added')}</span>}
              </button>
            )
          })}
        </section>
      ))}
      {open && tr && <Preview s={open} tr={tr} existingId={added?.get(open.id)} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Preview({ s, tr, existingId, onClose }: { s: Suggestion; tr: Translation; existingId: string | undefined; onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const built = useMemo(() => suggestionChunks(s, tr, newId), [s, tr])

  const add = async () => {
    setBusy(true)
    try { navigate(`/memory/${await addSuggestion(s, tr)}`) } catch { setFailed(true); setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={s.title}>
      <button className="absolute inset-0 cursor-default" aria-label={t('Close')} onClick={onClose} />
      <div className="card relative flex h-[88dvh] w-full max-w-lg flex-col gap-3 rounded-b-none p-4 sm:rounded-b-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xl font-black">{s.emoji} {s.title}</h2>
            <p className="text-sm text-muted">{built ? suggestionRef(s, built.book.name) : ''} · {s.about}</p>
          </div>
          <button onClick={onClose} className="text-2xl text-muted" aria-label={t('Close')}>✕</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {!built ? (
            <p className="text-red">{t('This translation does not have this passage.')}</p>
          ) : (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-muted">{t(built.chunks.length === 1 ? 'It comes as {n} chunk:' : 'It comes as {n} chunks:', { n: built.chunks.length })}</p>
              {built.chunks.map((c) => (
                <section key={c.id} className="flex flex-col gap-2">
                  <div className="card bg-green-soft p-2 font-extrabold">{c.icon} {c.title}</div>
                  {c.segments.map((g) => (
                    <p key={g.id} className={`card p-3 ${g.emojis ? 'leading-9' : ''}`}>
                      <sup className="mr-2 font-black text-blue">{g.verse}</sup>
                      <VerseWords seg={g} />
                    </p>
                  ))}
                </section>
              ))}
            </div>
          )}
        </div>
        {failed && <p className="text-sm text-red">{t('Could not save')}</p>}
        {existingId ? (
          <Link to={`/memory/${existingId}`} className="btn w-full !py-3.5 !text-lg">{t('Already added: open it')}</Link>
        ) : (
          <button className="btn w-full !py-3.5 !text-lg" disabled={!built || busy} onClick={() => void add()}>＋ {t('Add to my memories')}</button>
        )}
      </div>
    </div>
  )
}
