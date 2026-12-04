import { useEffect, useRef, useState } from 'react'
import ListenButton from '../components/ListenButton'
import Tip from '../components/Tip'
import VerseWords from '../components/VerseWords'
import { db, newId } from '../lib/db'
import { emojiForVisibleWord, withEmojis } from '../lib/emojiCue'
import { useT } from '../lib/i18n'
import { recordPlay } from '../lib/learning'
import { Link } from '../lib/nav'
import { EndSound, playSound } from '../lib/sound'
import { useWeakSpots, type WeakVerse } from '../lib/weakSpots'
import { useSettings } from '../store'

const SECOND_TRY = 0.6 // remembered after forgetting it once in this session

export default function WeakSpotsGame() {
  const t = useT()
  const live = useWeakSpots()
  const [items, setItems] = useState<WeakVerse[] | null>(null)
  const [run, setRun] = useState(0)

  // The list is fixed when the session starts: playing changes the schedule, which must not reshuffle it.
  useEffect(() => { if (items === null && live !== undefined) setItems(live) }, [live, items])

  const back = <Link to="/" className="text-blue">← {t('Home')}</Link>
  if (items === null) return <div className="flex flex-col gap-3">{back}<p className="text-muted">{t('Loading…')}</p></div>
  if (!items.length) return (
    <div className="flex flex-col items-center gap-4 pt-8 text-center">
      <div className="text-7xl" aria-hidden>🌟</div>
      <h1 className="text-2xl font-black">{t('No weak spots right now')}</h1>
      <p className="max-w-sm text-muted">{t('Everything you have practised is holding up. Come back when some verses start to fade.')}</p>
      <Link to="/" className="btn">{t('Home')}</Link>
    </div>
  )
  return <Session key={run} items={items} onAgain={() => { setItems(null); setRun((r) => r + 1) }} />
}

interface Entry { item: WeakVerse; second: boolean }
type Phase = 'cue' | 'shown'

function Session({ items, onAgain }: { items: WeakVerse[]; onAgain: () => void }) {
  const t = useT()
  const emojiMode = useSettings((s) => s.emojiMode)
  const startedAt = useRef(Date.now())
  const [queue, setQueue] = useState<Entry[]>(() => items.map((item) => ({ item, second: false })))
  const [at, setAt] = useState(0)
  const [phase, setPhase] = useState<Phase>('cue')
  const [results, setResults] = useState<Record<string, number>>({})
  const [finished, setFinished] = useState(false)

  const entry = queue[at]
  const total = items.length
  const doneCount = Object.keys(results).length

  const finish = async (final: Record<string, number>) => {
    setFinished(true)
    // Each verse is rescheduled in its own memory; the whole session counts as one game today.
    const groups = new Map<string, { memoryId: string; chunkId: string; segments: { segId: string; score: number }[] }>()
    for (const { seg, memoryId, chunkId } of items) {
      const g = groups.get(`${memoryId}:${chunkId}`) ?? { memoryId, chunkId, segments: [] }
      g.segments.push({ segId: seg.id, score: final[seg.id] ?? 0 })
      groups.set(`${memoryId}:${chunkId}`, g)
    }
    for (const g of groups.values()) {
      await recordPlay({ memoryId: g.memoryId, chunkId: g.chunkId, game: 'cards', level: 0, segments: g.segments, score: g.segments.reduce((n, s) => n + s.score, 0) / g.segments.length }, null)
    }
    const avg = items.reduce((n, i) => n + (final[i.seg.id] ?? 0), 0) / items.length
    await db.attempts.add({
      id: newId(), memoryId: items[0].memoryId, chunkId: items[0].chunkId, game: 'weak', accuracy: avg, wpm: 0,
      durationMs: Date.now() - startedAt.current, hinted: false, weakSegments: items.filter((i) => (final[i.seg.id] ?? 0) < 0.8).map((i) => i.seg.id), at: Date.now(),
    })
  }

  const advance = (nextQueue: Entry[], nextResults: Record<string, number>) => {
    setQueue(nextQueue); setResults(nextResults); setPhase('cue')
    if (at + 1 >= nextQueue.length) void finish(nextResults)
    else setAt(at + 1)
  }

  const remember = () => {
    playSound('correct')
    advance(queue, { ...results, [entry.item.seg.id]: entry.second ? SECOND_TRY : 1 })
  }
  const forgot = () => {
    playSound('wrong')
    if (entry.second) advance(queue, { ...results, [entry.item.seg.id]: 0 }) // forgotten twice
    else advance([...queue, { item: entry.item, second: true }], results) // it comes round again at the end
  }

  const stronger = Object.values(results).filter((s) => s >= SECOND_TRY).length
  const progress = Math.round((doneCount / total) * 100)
  const ref = (v: WeakVerse) => `${v.bookName} ${v.seg.chapter}:${v.seg.verse}`

  return (
    <div className="flex flex-col gap-4 pb-44">
      {finished && <EndSound passed={stronger / total >= 0.7} />}
      <div className="flex items-center gap-3">
        <Link to="/" className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-green transition-all" style={{ width: `${finished ? 100 : progress}%` }} /></div>
        <span className="shrink-0 rounded-xl bg-blue-soft px-2.5 py-1 text-sm font-black text-blue">🎯 {t('Weak spots')}</span>
      </div>
      <div>
        <h1 className="text-2xl font-black">{t('Fix my weak spots')}</h1>
        <p className="text-sm text-muted">{t('The verses you tend to forget or needed help with, from all your memories.')}</p>
      </div>
      {!finished && at === 0 && phase === 'cue' && <Tip id="weak">{t('Say each verse out loud, then check. Verses you forget come round once more at the end.')}</Tip>}

      {!finished ? (
        <div className="card flex min-h-56 flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-sm uppercase tracking-widest text-muted">{t('Verse {a} of {b}', { a: Math.min(doneCount + 1, total), b: total })}{entry.second ? ` · ${t('second try')}` : ''}</p>
          <p className="text-sm text-muted">{entry.item.memoryTitle}</p>
          <p className="text-3xl font-black text-blue">{ref(entry.item)}</p>
          {phase === 'cue' ? (
            <p className="text-muted">{t('Say it out loud.')}</p>
          ) : (
            <>
              <p className="text-xl font-bold leading-10"><VerseWords seg={withEmojis(entry.item.seg, emojiForVisibleWord(emojiMode))} /></p>
              <ListenButton id={`weak:${entry.item.seg.id}`} parts={[entry.item.seg.text]} label={t('Listen')} />
            </>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((v) => {
            const s = results[v.seg.id] ?? 0
            return (
              <li key={v.seg.id} className={`card flex items-center gap-3 p-3 ${s >= 1 ? '' : s >= SECOND_TRY ? '!border-gold' : '!border-red'}`}>
                <span className="text-2xl" aria-hidden>{s >= 1 ? '✅' : s >= SECOND_TRY ? '↻' : '✗'}</span>
                <span className="min-w-0">
                  <span className="block font-extrabold">{ref(v)}</span>
                  <span className="block truncate text-sm text-muted">{v.memoryTitle}</span>
                </span>
              </li>
            )
          })}
        </ul>
      )}

      <div className={`fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${finished ? 'border-green-soft bg-green-soft' : 'border-line bg-surface'}`}>
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3">
          {finished ? (
            <>
              <div className="min-w-0 text-green-dark">
                <div className="text-xl font-black">{t(stronger === 1 ? '{n} verse stronger' : '{n} verses stronger', { n: stronger })}</div>
                <div className="text-sm">{t('{a} of {b} remembered', { a: stronger, b: total })}</div>
              </div>
              <div className="flex w-full gap-2 [&>*]:flex-1 sm:w-auto sm:[&>*]:flex-none">
                <button className="btn btn-ghost" onClick={onAgain}>{t('Again')}</button>
                <Link to="/" className="btn">{t('Done')}</Link>
              </div>
            </>
          ) : phase === 'cue' ? (
            <button className="btn w-full !py-3.5 !text-lg" onClick={() => setPhase('shown')}>👁 {t('Show the verse')}</button>
          ) : (
            <div className="grid w-full grid-cols-2 gap-3">
              <button className="btn btn-ghost !text-red" onClick={forgot}>✗ {t('I forgot')}</button>
              <button className="btn" onClick={remember}>✓ {t('I remember')}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
