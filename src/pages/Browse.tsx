import { useEffect, useState } from 'react'
import { Route, Routes, useParams } from 'react-router-dom'
import { Link, useNavigate } from '../lib/nav'
import { getBook, getVerses, type Book, isOldTestament, loadIndex, loadTranslation, type Translation, type TranslationInfo } from '../lib/bible'
import { countInChapter, formatSelection } from '../lib/selection'
import { useT } from '../lib/i18n'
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
  const tt = useT()

  if (error) return <p className="card p-4 text-red">⚠️ {error}</p>
  if (!t) return <p className="text-muted">{tt('Loading…')}</p>

  return (
    <div className="flex flex-col gap-4">
      <select
        value={translationId ?? ''}
        onChange={(e) => setTranslationId(e.target.value)}
        className="card w-full bg-surface p-3 font-extrabold"
        aria-label={tt('Translation')}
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
  const tt = useT()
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
  return (
    <div className="flex flex-col gap-6">
      <Link to="/ideas" className="self-start text-sm text-muted underline">✨ {tt('Not sure what to memorize? See ideas')}</Link>
      {section(tt('Old Testament'), ot)}{section(tt('New Testament'), nt)}
    </div>
  )
}

/** Selection for the current book, or [] if the stored selection belongs elsewhere. */
function useBookSelection(t: Translation, bookId: string) {
  const key = `${t.id}/${bookId}`
  const store = useSelection()
  return { key, refs: store.key === key ? store.refs : [], store }
}

function SelectionBar({ book, refs, onClear }: { book: Book; refs: string[]; onClear: () => void }) {
  const tt = useT()
  const navigate = useNavigate()
  if (!refs.length) return null
  return (
    <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mx-auto max-w-2xl px-4">
      <div className="card flex items-center justify-between gap-3 bg-surface p-3">
        <div className="min-w-0">
          <div className="truncate font-black">{formatSelection(book, refs)}</div>
          <div className="text-sm text-muted">{tt(refs.length === 1 ? '{n} verse selected' : '{n} verses selected', { n: refs.length })}</div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <button className="text-blue" onClick={onClear}>{tt('Clear')}</button>
          <button className="btn" onClick={() => navigate('/new')}>{tt('Memorize')}</button>
        </div>
      </div>
    </div>
  )
}

function Chapters({ t }: { t: Translation }) {
  const tt = useT()
  const { bookId = '' } = useParams()
  const book = getBook(t, bookId)
  const { key, refs, store } = useBookSelection(t, bookId)
  const [pick, setPick] = useState(false)
  if (!book) return <p className="text-red">{tt('Book not found.')}</p>

  const chapters = book.chapters.map((verses, i) => ({ chapter: i + 1, count: verses.length }))
  const full = (c: number, n: number) => countInChapter(refs, c) === n
  const allSelected = chapters.every(({ chapter, count }) => full(chapter, count))

  return (
    <div className="flex flex-col gap-4 pb-28">
      <Link to="/bible" className="text-blue">← {tt('All books')}</Link>
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-black">{book.name}</h1>
        <div className="flex gap-2">
          {pick && (
            <button className="btn btn-ghost !px-3 !py-2 !text-xs" onClick={() => store.setChapters(key, chapters, !allSelected)}>
              {allSelected ? tt('None') : tt('All')}
            </button>
          )}
          <button className={`btn !px-3 !py-2 !text-xs ${pick ? '' : 'btn-blue'}`} onClick={() => setPick(!pick)}>
            {pick ? tt('Done') : tt('Select chapters')}
          </button>
        </div>
      </div>
      <p className="text-sm text-muted">
        {pick ? tt('Tap chapters to select them, for example 5, 6 and 7.') : tt('Tap a chapter to read it and pick verses.')}
      </p>
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
        {chapters.map(({ chapter, count }) => {
          const n = countInChapter(refs, chapter)
          const style = n === count ? 'card-selected' : n > 0 ? '!border-blue' : ''
          const cls = `card relative py-3 text-center ${style}`
          const dot = n > 0 && n < count && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-blue" />
          return pick ? (
            <button key={chapter} className={cls} onClick={() => store.setChapters(key, [{ chapter, count }], n !== count)}>
              {chapter}{dot}
            </button>
          ) : (
            <Link key={chapter} to={`/bible/${bookId}/${chapter}`} className={cls}>{chapter}{dot}</Link>
          )
        })}
      </div>
      <SelectionBar book={book} refs={refs} onClear={store.clear} />
    </div>
  )
}

function Verses({ t }: { t: Translation }) {
  const tt = useT()
  const { bookId = '', chapter = '1' } = useParams()
  const book = getBook(t, bookId)
  const num = Number(chapter)
  const verses = getVerses(t, bookId, num)
  const { key, refs, store } = useBookSelection(t, bookId)

  if (!book || !verses.length) return <p className="text-red">{tt('Chapter not found.')}</p>

  const chosen = new Set(refs)
  const inChapter = countInChapter(refs, num)
  const allIn = inChapter === verses.length
  const info = { chapter: num, count: verses.length }

  return (
    <div className="flex flex-col gap-4 pb-28">
      <Link to={`/bible/${bookId}`} className="text-blue">← {book.name}</Link>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">{book.name} {num}</h1>
        <button className="text-blue" onClick={() => store.setChapters(key, [info], !allIn)}>
          {allIn ? tt('Deselect chapter') : tt('Select chapter')}
        </button>
      </div>
      <ul className="flex flex-col gap-2">
        {verses.map((v) => (
          <li key={v.n}>
            <button onClick={() => store.toggleVerse(key, num, v.n)} className={`card w-full p-3 text-left ${chosen.has(`${num}:${v.n}`) ? 'card-selected' : ''}`}>
              <sup className="mr-2 font-black text-blue">{v.n}</sup>{v.text}
            </button>
          </li>
        ))}
      </ul>
      <div className="flex justify-between">
        {num > 1 ? <Link to={`/bible/${bookId}/${num - 1}`} className="btn btn-ghost">← {num - 1}</Link> : <span />}
        {num < book.chapters.length ? <Link to={`/bible/${bookId}/${num + 1}`} className="btn btn-ghost">{num + 1} →</Link> : <span />}
      </div>
      <SelectionBar book={book} refs={refs} onClear={store.clear} />
    </div>
  )
}
