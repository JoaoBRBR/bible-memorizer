import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Link, useNavigate } from '../lib/nav'
import IconPicker from '../components/IconPicker'
import ListenButton from '../components/ListenButton'
import ShareSheet from '../components/ShareSheet'
import EmojiSheet from '../components/EmojiSheet'
import VerseEditor from '../components/VerseEditor'
import VerseWords from '../components/VerseWords'
import { db, refLabel, type Attempt, type Chunk, type Memory } from '../lib/db'
import { examStatus } from '../lib/exam'
import { editSegmentIn, isEdited, revertSegmentIn } from '../lib/edit'
import { LEVELS } from '../lib/fade'
import { useT } from '../lib/i18n'
import { useChunkInfos } from '../lib/learning'
import { guessLang, speechRef } from '../lib/speech'
import { tabAfterSwipe, useSwipe } from '../lib/swipe'
import { isSessionPath, pathOf } from '../lib/navPlan'
import { forgetView, getView, restoreScroll, saveView } from '../lib/viewState'
import { scorableWords } from '../lib/marks'
import { emojiAt, hasEmojis, setWordEmoji } from '../lib/wordEmoji'
import { commitChunks, joinWithPrevious, rangeLabel, setChunkMeta, splitChunk, versesToReset } from '../lib/organize'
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
  // Coming back from a game (or anywhere): the same tab, and the same spot in it.
  const initial = useRef(getView(id))
  const [view, setView] = useState<View>(() => initial.current?.tab ?? 'path')
  const rootRef = useRef<HTMLDivElement>(null)
  const settled = useRef(false) // false while the saved scroll position is being restored
  const [slide, setSlide] = useState<'left' | 'right' | null>(null)
  const [sharing, setSharing] = useState(false)
  /** Details is being edited: a stray swipe must not throw the changes away. */
  const [editingDetails, setEditingDetails] = useState(false)
  const exams = useLiveQuery(() => db.exams.where('memoryId').equals(id).toArray(), [id])

  const goTo = (next: View, from: 'left' | 'right' | null = null) => {
    setSlide(from); setView(next)
    saveView(id, { tab: next, scroll: 0 })
    document.querySelector('main')?.scrollTo(0, 0)
  }

  // Remember how far this memory is scrolled; closing a game then lands you on the same spot.
  useLayoutEffect(() => {
    const main = document.querySelector('main')
    if (!main) return
    const onScroll = () => { if (settled.current && rootRef.current?.isConnected) saveView(id, { scroll: main.scrollTop }) }
    main.addEventListener('scroll', onScroll, { passive: true })
    return () => main.removeEventListener('scroll', onScroll)
  }, [id])

  // Leaving for a game: keep the spot, so closing the game brings you back. Leaving for anywhere else: forget it,
  // so the next visit starts fresh at the top of the Path.
  useLayoutEffect(() => () => {
    const path = pathOf(window.location.hash.replace(/^#/, ''))
    if (!isSessionPath(path) && !path.startsWith(`/memory/${id}`)) forgetView(id)
  }, [id])

  // Once the memory has loaded, scroll back to where you were (or to the top for a first visit).
  const loaded = memory !== undefined
  useEffect(() => {
    if (!loaded) return
    const main = document.querySelector('main')
    const target = initial.current?.scroll ?? 0
    if (!main || target <= 0) { main?.scrollTo(0, 0); settled.current = true; return }
    settled.current = false
    return restoreScroll(main, target, 1500, () => { settled.current = true })
  }, [loaded, id])
  const swipe = useSwipe((dir) => {
    const next = tabAfterSwipe(TABS.map((x) => x.id), view, dir)
    if (next) goTo(next, dir) // swiping left: the new tab comes in from the right
  }, !editingDetails)

  if (memory === undefined) return <p className="text-muted">{t('Loading…')}</p>
  if (memory === null) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Memory not found.')}</p></div>
  )

  const total = memory.chunks.reduce((n, c) => n + c.segments.length, 0)
  const words = memory.chunks.reduce((n, c) => n + c.segments.reduce((m, s) => m + scorableWords(s.text).length, 0), 0)

  return (
    <div ref={rootRef} className="flex min-h-[75dvh] touch-pan-y flex-col gap-5 pb-10" {...swipe}>
      <Link to="/memories" className="text-blue">← {t('My memories')}</Link>
      <div className="relative">
        <button
          className="absolute right-0 top-0 flex h-9 w-9 items-center justify-center rounded-full text-lg active:bg-line"
          onClick={() => setSharing(true)} aria-label={t('Share this memory')} title={t('Share this memory')}
        >
          📤
        </button>
        <h1 className="pr-10 text-2xl font-black">{memory.title}{exams && examStatus(exams).state === 'passed' && <span className="ml-2" title={t('Final test passed')}>👑</span>}</h1>
        <p className="text-sm text-muted">{memory.translationName} · {t(memory.chunks.length === 1 ? '{n} chunk' : '{n} chunks', { n: memory.chunks.length })} · {t(total === 1 ? '{n} verse' : '{n} verses', { n: total })} · {t('{n} words', { n: words })}</p>
      </div>

      <div className="flex rounded-xl border-2 border-line p-0.5 text-center text-sm" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={view === tab.id}
            onClick={() => goTo(tab.id, TABS.findIndex((x) => x.id === tab.id) > TABS.findIndex((x) => x.id === view) ? 'left' : 'right')}
            className={`flex-1 rounded-lg px-3 py-1.5 ${view === tab.id ? 'bg-blue text-white' : 'text-muted'}`}
          >
            {tab.icon} {t(tab.label)}
          </button>
        ))}
      </div>

      <div key={view} className={slide === 'left' ? 'tab-in-from-right' : slide === 'right' ? 'tab-in-from-left' : ''}>
        {view === 'path' && <MemoryPath memory={memory} />}
        {view === 'details' && <Details memory={memory} onDeleted={() => navigate('/memories', { replace: true })} onEditingChange={setEditingDetails} />}
        {view === 'read' && <MemoryRead memory={memory} />}
      </div>
      {sharing && <ShareSheet memory={memory} onClose={() => setSharing(false)} />}
    </div>
  )
}

function Details({ memory, onDeleted, onEditingChange }: { memory: Memory; onDeleted: () => void; onEditingChange: (editing: boolean) => void }) {
  const t = useT()
  const id = memory.id
  const attempts = useLiveQuery(() => db.attempts.where('memoryId').equals(id).toArray(), [id])
  const progress = useLiveQuery(() => db.progress.where('memoryId').equals(id).toArray(), [id])
  const infos = useChunkInfos(id)
  const fadeVariant = useSettings((s) => s.fadeVariant)
  const uiLang = useSettings((s) => s.lang)
  /** The working copy while editing; null when just looking. */
  const [draft, setDraft] = useState<Chunk[] | null>(null)
  const [open, setOpen] = useState<Set<string>>(new Set())
  const hiddenVerses = useSettings((s) => s.hiddenVerses)
  const toggleVerses = useSettings((s) => s.toggleVerses)
  const [editing, setEditing] = useState<string | null>(null)

  /** "Emoji on words" mode: verses become blocks of words you can tap. */
  const [emojiOn, setEmojiOn] = useState(false)
  const [pickWord, setPickWord] = useState<{ segId: string; index: number; word: string } | null>(null)

  const editMode = draft !== null
  useEffect(() => { onEditingChange(editMode); return () => onEditingChange(false) }, [editMode, onEditingChange])
  /** Changing the structure (names, chunks, verse text) is off while choosing emojis. */
  const structural = editMode && !emojiOn
  const chunks = draft ?? memory.chunks
  const editingSeg = chunks.flatMap((c) => c.segments).find((s) => s.id === editing)
  const toggleOpen = (chunkId: string) => setOpen((o) => { const n = new Set(o); n.has(chunkId) ? n.delete(chunkId) : n.add(chunkId); return n })
  const change = (fn: (c: Chunk[]) => Chunk[]) => setDraft((d) => (d ? fn(d) : d))

  const bestTitle = (g: 'order' | 'letters' | 'type') =>
    g === 'order' ? t('Best word-order score') : g === 'letters' ? t('Best first-letters score') : t('Best typing score')

  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(memory.chunks)
  const cancel = () => {
    if (dirty && !confirm(t('Discard your changes?'))) return
    setDraft(null); setEmojiOn(false); setPickWord(null)
  }
  const save = async () => {
    if (!draft) return
    const named = draft.map((c) => (c.title.trim() ? c : { ...c, title: rangeLabel(memory.bookName, c.segments) }))
    const n = versesToReset(memory.chunks, named).length
    if (n > 0 && !confirm(t(n === 1 ? '{n} verse will start again from zero, because its words or its chunk changed. Save?' : '{n} verses will start again from zero, because their words or their chunk changed. Save?', { n }))) return
    await commitChunks(id, named)
    setDraft(null); setEmojiOn(false); setPickWord(null)
  }

  const remove = async () => {
    if (!confirm(t('Delete "{title}"? This cannot be undone.', { title: memory.title }))) return
    await db.transaction('rw', [db.memories, db.attempts, db.progress, db.cards, db.coach, db.marks, db.exams], async () => {
      await db.memories.delete(id)
      await db.attempts.where('memoryId').equals(id).delete()
      await db.progress.where('memoryId').equals(id).delete()
      await db.cards.where('memoryId').equals(id).delete()
      await db.coach.where('memoryId').equals(id).delete()
      await db.marks.where('memoryId').equals(id).delete()
      await db.exams.where('memoryId').equals(id).delete()
    })
    onDeleted()
  }

  const verse = (s: Chunk['segments'][number]) => (
    <div key={s.id} className="card flex items-start gap-2 p-3">
      <p className={`min-w-0 flex-1 ${emojiOn || hasEmojis(s) ? 'leading-9' : ''}`}>
        <sup className="mr-2 font-black text-blue" title={refLabel(memory, s)}>{s.chapter}:{s.verse}</sup>
        {isEdited(s) && <span className="mr-1 text-gold" title={s.source ? t('Edited · from {name}', { name: s.source }) : t('Edited')} aria-label={t('Edited')}>✎</span>}
        <VerseWords seg={s} onWord={emojiOn ? (index, word) => setPickWord({ segId: s.id, index, word }) : undefined} />
      </p>
      {!editMode && <ListenButton id={`verse:${s.id}`} parts={[s.text]} className="shrink-0" />}
      {structural && (
        <button className="shrink-0 rounded-lg p-1 text-lg text-muted active:bg-line" onClick={() => setEditing(s.id)} aria-label={t('Edit verse')} title={t('Edit verse')}>✏️</button>
      )}
    </div>
  )

  return (
    <div className="flex flex-col gap-5">
      {editMode ? (
        <div className="card flex flex-col gap-2 bg-blue-soft p-3">
          <p className="text-sm text-blue">
            {emojiOn
              ? t('Tap a word to put an emoji above it. Emojis never reset your progress.')
              : t('Editing: change names and icons, join or split chunks, and edit verses. Progress restarts only for verses whose words or chunk change.')}
          </p>
          <div className="flex items-center gap-2">
            <button className={`btn !px-3 !py-2 !text-sm ${emojiOn ? '' : 'btn-ghost'}`} aria-pressed={emojiOn} onClick={() => setEmojiOn((v) => !v)}>
              😀 {t('Emoji on words')}
            </button>
            <span className="ml-auto flex gap-2 border-l-2 border-line pl-3">
              <button className="btn btn-ghost !px-4 !py-2 !text-sm" onClick={cancel}>{t('Cancel')}</button>
              <button className="btn !px-4 !py-2 !text-sm" disabled={!dirty} onClick={() => void save()}>{t('Save')}</button>
            </span>
          </div>
        </div>
      ) : (
        <div className="card flex items-center gap-2 bg-blue-soft p-3 text-blue">
          <p className="flex-1 text-center">{t('Free play: pick any chunk and any game, whenever you like.')}</p>
          <button
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg active:bg-line"
            onClick={() => setDraft(memory.chunks)} aria-label={t('Edit memory')} title={t('Edit memory')}
          >
            ✏️
          </button>
        </div>
      )}

      {!editMode && memory.chunks.length > 0 && (
        <section className="card flex flex-col gap-2 p-3">
          <h2 className="font-extrabold">🌍 {t('Whole memory')}</h2>
          <p className="text-sm text-muted">{t('Practise the entire memory at once. This is only practice: it is not the final test.')}</p>
          <div className="flex flex-wrap gap-2">
            <Link to={`/memory/${memory.id}/fade/all/${fadeVariant}`} className="btn !px-3 !py-1.5 !text-xs">▶ {t('Practice')}</Link>
            <Link to={`/memory/${memory.id}/order/all`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🔀 {t('Word order')}</Link>
            <Link to={`/memory/${memory.id}/choose/all`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🎯 {t('Pick the word')}</Link>
            {memory.chunks.reduce((n, c) => n + c.segments.length, 0) > 1 && <Link to={`/memory/${memory.id}/next/all`} className="btn btn-blue !px-3 !py-1.5 !text-xs">➡️ {t('What comes next?')}</Link>}
            <Link to={`/memory/${memory.id}/letters/all`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🔤 {t('First letters')}</Link>
            <Link to={`/memory/${memory.id}/type/all`} className="btn btn-blue !px-3 !py-1.5 !text-xs">⌨ {t('Type it')}</Link>
            <Link to={`/memory/${memory.id}/recite/all`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🗣️ {t('Recite')}</Link>
            <Link to={`/memory/${memory.id}/cards/all`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🃏 {t('Card by card')}</Link>
            <Link to={`/memory/${memory.id}/blur/all`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🌫️ {t('Blur')}</Link>
          </div>
          <p className="text-sm text-muted">{t('Try the final test without any pressure:')}</p>
          <div className="flex flex-wrap gap-2">
            <Link to={`/memory/${memory.id}/exam?practice=spots`} className="btn btn-ghost !px-3 !py-1.5 !text-xs">📍 {t('Spot checks')}</Link>
            <Link to={`/memory/${memory.id}/exam?practice=all`} className="btn btn-ghost !px-3 !py-1.5 !text-xs">🏁 {t('Whole test')}</Link>
          </div>
        </section>
      )}

      {chunks.map((c, ci) => {
        const info = infos?.find((i) => i.chunkId === c.id)
        const expanded = open.has(c.id)
        const level = (progress?.find((p) => p.id === `${c.id}:${fadeVariant}`)?.level ?? 0) + 1
        const bests = (['order', 'letters', 'type'] as const).map((g) => [g, best(attempts, c.id, g)] as const).filter(([, v]) => v !== null)
        return (
          <section key={c.id} className="flex flex-col gap-2">
            {structural && ci > 0 && (
              <button className="self-start text-sm text-blue" onClick={() => change((d) => joinWithPrevious(d, c.id, memory.bookName))}>⤒ {t('Join with previous')}</button>
            )}
            <div className="card flex flex-col gap-2 bg-green-soft p-2">
              {emojiOn ? (
                <div className="flex items-center gap-2">
                  {c.icon && <span className="text-xl" aria-hidden>{c.icon}</span>}
                  <h2 className="min-w-0 flex-1 font-extrabold">{c.title || rangeLabel(memory.bookName, c.segments)}</h2>
                </div>
              ) : editMode ? (
                <div className="flex items-center gap-2">
                  <IconPicker size="sm" value={c.icon} onChange={(icon) => change((d) => setChunkMeta(d, c.id, { icon }))} />
                  <input
                    value={c.title}
                    onChange={(e) => change((d) => setChunkMeta(d, c.id, { title: e.target.value }))}
                    placeholder={rangeLabel(memory.bookName, c.segments)}
                    className="card min-w-0 flex-1 bg-surface p-2 font-extrabold"
                    aria-label={t('Title of chunk {n}', { n: ci + 1 })}
                  />
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    {c.icon && <span className="text-xl" aria-hidden>{c.icon}</span>}
                    <h2 className="min-w-0 flex-1 font-extrabold">{c.title}</h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/memory/${memory.id}/fade/${c.id}/${fadeVariant}`} className="btn !px-3 !py-1.5 !text-xs">▶ {t('Practice')}</Link>
                    <span className="text-sm text-green-dark" title={t('Practice level for this chunk')}>🌱 {t('Lv')} {level}/{LEVELS.length}</span>
                    <ListenButton
                      id={`chunk:${c.id}`} className="ml-auto"
                      parts={[
                        speechRef(memory.bookName, c.segments[0].chapter, c.segments[0].verse, guessLang(c.segments.map((x) => x.text).join(' '), uiLang)),
                        ...c.segments.map((x) => x.text),
                      ]}
                    />
                    <button
                      className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-blue active:bg-line"
                      aria-expanded={expanded} onClick={() => toggleOpen(c.id)}
                    >
                      {expanded ? t('Less') : t('More')} <span aria-hidden>{expanded ? '▴' : '▾'}</span>
                    </button>
                  </div>
                  {expanded && (
                    <div className="flex flex-col gap-2 border-t-2 border-line pt-2">
                      <div className="flex flex-wrap gap-2">
                        <Link to={`/memory/${memory.id}/order/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🔀 {t('Word order')}</Link>
                        <Link to={`/memory/${memory.id}/choose/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🎯 {t('Pick the word')}</Link>
                        {(c.segments.length > 1 || memory.chunks[0]?.id !== c.id) && <Link to={`/memory/${memory.id}/next/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">➡️ {t('What comes next?')}</Link>}
                        <Link to={`/memory/${memory.id}/letters/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🔤 {t('First letters')}</Link>
                        <Link to={`/memory/${memory.id}/type/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">⌨ {t('Type it')}</Link>
                        <Link to={`/memory/${memory.id}/recite/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🗣️ {t('Recite')}</Link>
                        <Link to={`/memory/${memory.id}/cards/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🃏 {t('Card by card')}</Link>
                        <Link to={`/memory/${memory.id}/blur/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">🌫️ {t('Blur')}</Link>
                        {c.segments.length > 1 && <Link to={`/memory/${memory.id}/verses/${c.id}`} className="btn btn-blue !px-3 !py-1.5 !text-xs">↕️ {t('Verse order')}</Link>}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-green-dark">
                        {info && <span title={t('How well this chunk is memorized')}>🧠 {Math.round(info.mastery * 100)}%</span>}
                        {bests.map(([g, v]) => (
                          <span key={g} title={bestTitle(g)}>
                            {g === 'order' ? '🔀' : g === 'letters' ? '🔤' : '⌨'} {v}%
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
            {!editMode && (
              <button className="self-start rounded-lg px-1 text-sm text-blue" aria-expanded={!hiddenVerses[c.id]} onClick={() => toggleVerses(c.id)}>
                {hiddenVerses[c.id] ? `▸ ${t('Show verses')}` : `▾ ${t('Hide verses')}`}
              </button>
            )}
            {(editMode || !hiddenVerses[c.id]) && (
            <ul className="flex flex-col">
              {c.segments.map((s, si) => (
                <li key={s.id} className="flex flex-col">
                  {structural && si > 0 && (
                    <button className="my-0.5 block w-full text-center text-xs text-muted hover:text-blue" onClick={() => change((d) => splitChunk(d, c.id, si, memory.bookName))}>✂ {t('split here')}</button>
                  )}
                  <div className={editMode || si === 0 ? '' : 'mt-2'}>{verse(s)}</div>
                </li>
              ))}
            </ul>
            )}
          </section>
        )
      })}
      {!editMode && <button className="self-start text-red" onClick={() => void remove()}>{t('Delete memory')}</button>}
      {pickWord && (() => {
        const seg = chunks.flatMap((c) => c.segments).find((s) => s.id === pickWord.segId)
        if (!seg) return null
        return (
          <EmojiSheet
            word={pickWord.word.replace(/[^\p{L}\p{N}'’-]/gu, '')}
            value={emojiAt(seg, pickWord.index)}
            onPick={(emoji) => change((d) => setWordEmoji(d, pickWord.segId, pickWord.index, emoji))}
            onClose={() => setPickWord(null)}
          />
        )
      })()}
      {editingSeg && (
        <VerseEditor
          key={editingSeg.id} bookName={memory.bookName} seg={editingSeg} onClose={() => setEditing(null)}
          onSave={(edit) => change((d) => editSegmentIn(d, editingSeg.id, edit))}
          onRevert={() => change((d) => revertSegmentIn(d, editingSeg.id))}
        />
      )}
    </div>
  )
}
