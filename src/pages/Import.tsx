import { useEffect, useMemo, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import VerseWords from '../components/VerseWords'
import { loadIndex, loadTranslation, type Translation, type TranslationInfo } from '../lib/bible'
import { db } from '../lib/db'
import { useT } from '../lib/i18n'
import { Link, useNavigate } from '../lib/nav'
import { decodeShare, parseShared, sharedToMemory, type SharedMemory } from '../lib/share'
import { useSettings } from '../store'

/** Someone shared a memory: see what it is, then add it to your own. Never replaces anything. */
export default function Import() {
  const t = useT()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const location = useLocation()
  const { translationId, setTranslationId } = useSettings()
  const [shared, setShared] = useState<SharedMemory | null | undefined>(undefined) // undefined: reading it
  const [infos, setInfos] = useState<TranslationInfo[]>([])
  const [tr, setTr] = useState<Translation | null>(null)
  const [busy, setBusy] = useState(false)

  // From a file (handed over by the Memories page) or from a link.
  useEffect(() => {
    const fromFile = (location.state as { shared?: unknown } | null)?.shared
    if (fromFile) { setShared(parseShared(fromFile)); return }
    const code = params.get('d')
    if (!code) { setShared(null); return }
    let alive = true
    void decodeShare(code).then((s) => alive && setShared(s))
    return () => { alive = false }
  }, [params, location.state])

  // A references-only share needs a Bible to read the words from.
  const needsText = shared?.k === 'refs'
  useEffect(() => {
    if (!needsText) return
    loadIndex().then((list) => {
      setInfos(list)
      if (list.length && !list.some((i) => i.id === translationId)) setTranslationId(list[0].id)
    }).catch(() => setInfos([]))
  }, [needsText, translationId, setTranslationId])
  useEffect(() => {
    if (!needsText || !translationId) return
    let alive = true
    setTr(null)
    loadTranslation(translationId).then((x) => alive && setTr(x)).catch(() => alive && setTr(null))
    return () => { alive = false }
  }, [needsText, translationId])

  const built = useMemo(() => (shared && (shared.k === 'text' || tr) ? sharedToMemory(shared, tr ?? undefined) : null), [shared, tr])

  const add = async () => {
    if (!built) return
    setBusy(true)
    await db.memories.add(built.memory)
    navigate(`/memory/${built.memory.id}`, { replace: true })
  }

  const back = <Link to="/" className="text-blue">← {t('Home')}</Link>

  if (shared === undefined) return <div className="flex flex-col gap-3">{back}<p className="text-muted">{t('Loading…')}</p></div>
  if (shared === null) return (
    <div className="flex flex-col gap-3">
      {back}
      <p className="card p-4 text-red">{t('This link or file is not a Memorizer memory, or it is damaged.')}</p>
    </div>
  )

  const verses = shared.c.reduce((n, c) => n + c.s.length, 0)
  return (
    <div className="flex flex-col gap-4 pb-28">
      {back}
      <div>
        <p className="text-sm uppercase tracking-widest text-muted">📥 {t('A memory was shared with you')}</p>
        <h1 className="text-2xl font-black">{shared.n}</h1>
        <p className="text-sm text-muted">
          {shared.bn} · {t(shared.c.length === 1 ? '{n} chunk' : '{n} chunks', { n: shared.c.length })} · {t(verses === 1 ? '{n} verse' : '{n} verses', { n: verses })}
          {shared.k === 'text' && shared.tr ? ` · ${shared.tr}` : ''}
        </p>
      </div>

      {needsText && (
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">{t('The words come from your Bible:')}</span>
          <select value={translationId ?? ''} onChange={(e) => setTranslationId(e.target.value)} className="card w-full bg-surface p-3 font-extrabold" aria-label={t('Translation')}>
            {infos.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        </label>
      )}
      {built && built.missing > 0 && <p className="card bg-gold/20 p-3 text-sm">{t(built.missing === 1 ? '{n} verse is missing in this translation and was left out.' : '{n} verses are missing in this translation and were left out.', { n: built.missing })}</p>}
      {needsText && !tr && <p className="text-muted">{t('Loading…')}</p>}
      {needsText && tr && !built && <p className="text-red">{t('This translation does not have these verses.')}</p>}

      {built && (
        <div className="flex flex-col gap-4">
          {built.memory.chunks.map((c) => (
            <section key={c.id} className="flex flex-col gap-2">
              <div className="card bg-green-soft p-2 font-extrabold">{c.icon} {c.title}</div>
              {c.segments.map((g) => (
                <p key={g.id} className={`card p-3 ${g.emojis ? 'leading-9' : ''}`}>
                  <sup className="mr-2 font-black text-blue">{g.chapter}:{g.verse}</sup>
                  <VerseWords seg={g} />
                </p>
              ))}
            </section>
          ))}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mx-auto max-w-2xl px-4">
        <div className="card flex items-center gap-3 bg-surface p-3">
          <Link to="/" className="btn btn-ghost">{t('Not now')}</Link>
          <button className="btn flex-1" disabled={!built || busy} onClick={() => void add()}>＋ {t('Add to my memories')}</button>
        </div>
      </div>
    </div>
  )
}
