import { useEffect, useState } from 'react'
import { Link, Route, Routes, useParams } from 'react-router-dom'
import { getBook, getVerses, isOldTestament, loadIndex, loadTranslation, type Translation, type TranslationInfo } from '../lib/bible'
import { useSelection, useSettings } from '../store'

function useTranslation() {
  const { translationId, setTranslationId } = useSettings()
  const [infos, setInfos] = useState<TranslationInfo[]>([])
  const [t, setT] = useState<Translation | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadIndex().then((list) => {
      setInfos(list)
      if (list.length && !list.some((i) => i.id === translationId)) setTranslationId(list[0].id)
    }).catch((e: Error) => setError(e.message))
  }, [translationId, setTranslationId])

  useEffect(() => {
    if (!translationId) return
    let alive = true
    loadTranslation(translationId).then((tr) => alive && setT(tr)).catch((e: Error) => alive && setError(e.message))
    return () => { alive = false }
  }, [translationId])

  return { infos, t, error, translationId, setTranslationId }
}

export default function Browse() {
  const { infos, t, error, translationId, setTranslationId } = useTranslation()

  if (error) return <p className="card p-4 text-red">⚠️ {error}</p>
  if (!t) return <p className="text-muted">Loading…</p>

  return (
    <div className="flex flex-col gap-4">
      <select
        value={translationId ?? ''}
        onChange={(e) => setTranslationId(e.target.value)}
        className="card w-full bg-white p-3 font-extrabold"
        aria-label="Translation"
      >
        {infos.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
      </select>
      <Routes>
        <Route index element={<Books t={t} />} />
        <Route path=":bookId" element={<Chapters t={t} />} />
        <Route path=":bookId/:chapter" element={<Verses t={t} />} />
      </Routes>
    </div>
  )
}

function Books({ t }: { t: Translation }) {
  const section = (title: string, books: Translation['books']) => (
    <section key={title}>
      <h2 className="mb-2 text-sm uppercase tracking-widest text-muted">{title}</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {books.map((b) => (
          <Link key={b.id} to={`/bible/${b.id}`} className="card p-3 text-center active:translate-y-0.5">{b.name}</Link>
        ))}
      </div>
    </section>
  )
  const ot = t.books.filter((b) => isOldTestament(t, b.id))
  const nt = t.books.filter((b) => !isOldTestament(t, b.id))
  return <div className="flex flex-col gap-6">{section('Old Testament', ot)}{section('New Testament', nt)}</div>
}

function Chapters({ t }: { t: Translation }) {
  const { bookId = '' } = useParams()
  const book = getBook(t, bookId)
  if (!book) return <p className="text-red">Book not found.</p>
  return (
    <div className="flex flex-col gap-4">
      <Link to="/bible" className="text-blue">← All books</Link>
      <h1 className="text-2xl font-black">{book.name}</h1>
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
        {book.chapters.map((_, i) => (
          <Link key={i} to={`/bible/${bookId}/${i + 1}`} className="card py-3 text-center">{i + 1}</Link>
        ))}
      </div>
    </div>
  )
}

function Verses({ t }: { t: Translation }) {
  const { bookId = '', chapter = '1' } = useParams()
  const book = getBook(t, bookId)
  const num = Number(chapter)
  const verses = getVerses(t, bookId, num)
  const key = `${t.id}/${bookId}/${num}`
  const { key: selKey, verses: selected, toggle, setAll, clear } = useSelection()
  const active = selKey === key ? selected : []
  const [notice, setNotice] = useState(false)

  useEffect(() => { setNotice(false) }, [key])

  if (!book || !verses.length) return <p className="text-red">Chapter not found.</p>

  const label = active.length
    ? `${book.name} ${num}:${active[0]}${active.length > 1 ? `–${active[active.length - 1]}` : ''}`
    : ''

  return (
    <div className="flex flex-col gap-4 pb-28">
      <Link to={`/bible/${bookId}`} className="text-blue">← {book.name}</Link>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">{book.name} {num}</h1>
        <button className="text-blue" onClick={() => (active.length === verses.length ? clear() : setAll(key, verses.map((v) => v.n)))}>
          {active.length === verses.length ? 'Clear' : 'Select all'}
        </button>
      </div>
      <ul className="flex flex-col gap-2">
        {verses.map((v) => (
          <li key={v.n}>
            <button onClick={() => toggle(key, v.n)} className={`card w-full p-3 text-left ${active.includes(v.n) ? 'card-selected' : ''}`}>
              <sup className="mr-2 font-black text-blue">{v.n}</sup>{v.text}
            </button>
          </li>
        ))}
      </ul>
      {active.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mx-auto max-w-2xl px-4">
          <div className="card flex items-center justify-between gap-3 bg-white p-3">
            <div>
              <div className="font-black">{label}</div>
              <div className="text-sm text-muted">{notice ? 'Memories arrive in the next step!' : `${active.length} verse${active.length > 1 ? 's' : ''} selected`}</div>
            </div>
            <button className="btn" onClick={() => setNotice(true)}>Memorize</button>
          </div>
        </div>
      )}
    </div>
  )
}
