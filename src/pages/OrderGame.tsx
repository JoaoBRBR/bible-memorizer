import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { db, newId, type Chunk, type Memory } from '../lib/db'
import { isScorable, nextLevel } from '../lib/fade'
import {
  DECOY_COUNTS, ORDER_MAX, isSolved, markOrder, orderLevelLabel, pickDecoys, runScore, shuffleUnsolved, verseScore,
} from '../lib/order'

const PASS = 0.85
const spring = { type: 'spring', stiffness: 520, damping: 38 } as const

interface Chip { id: string; text: string; decoy: boolean }
interface Round {
  chips: Chip[]
  bank: string[] // chip ids in display order (placed ones keep a ghost slot)
  placed: string[]
  status: 'building' | 'wrong' | 'correct'
  marks: boolean[]
  firstCorrect: number | null
  shown: boolean
}
interface Summary { score: number; shown: number; verses: number }
interface Outcome { level: number; change: 'up' | 'down' | 'same' }

export default function OrderGame() {
  const { id = '', chunkId = '' } = useParams()
  return <OrderPage key={`${id}:${chunkId}`} id={id} chunkId={chunkId} />
}

function OrderPage({ id, chunkId }: { id: string; chunkId: string }) {
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const progress = useLiveQuery(() => db.progress.get(`${chunkId}:order`).then((p) => p ?? null), [chunkId])
  const [level, setLevel] = useState<number | null>(null)
  const [runKey, setRunKey] = useState(0)

  useEffect(() => { if (progress !== undefined && level === null) setLevel(progress?.level ?? 0) }, [progress, level])

  if (memory === undefined || progress === undefined || level === null) return <p className="text-muted">Loading…</p>
  const chunk = memory?.chunks.find((c) => c.id === chunkId)
  if (!memory || !chunk) return (
    <div className="flex flex-col gap-3"><Link to="/" className="text-blue">← Home</Link><p className="text-red">Chunk not found.</p></div>
  )

  const restart = (l: number) => { setLevel(Math.min(Math.max(l, 0), ORDER_MAX)); setRunKey((k) => k + 1) }

  const onFinish = (summary: Summary, durationMs: number): Outcome => {
    const out = nextLevel(level, summary.score, ORDER_MAX)
    const now = Date.now()
    void db.attempts.add({
      id: newId(), memoryId: memory.id, chunkId: chunk.id, game: 'order',
      accuracy: summary.score, wpm: 0, durationMs, hinted: summary.shown > 0, at: now,
    })
    void db.progress.put({
      id: `${chunk.id}:order`, memoryId: memory.id, chunkId: chunk.id, variant: 'order',
      level: out.level, runs: (progress?.runs ?? 0) + 1, updatedAt: now,
    })
    return out
  }

  return (
    <div className="flex flex-col gap-4 pb-44">
      <div className="flex items-center gap-3">
        <Link to={`/memory/${memory.id}`} className="text-2xl text-muted" aria-label="Close">✕</Link>
        <p className="text-sm uppercase tracking-widest text-muted">Word order</p>
      </div>
      <div>
        <h1 className="text-2xl font-black">{chunk.title}</h1>
        <div className="mt-2 flex items-center gap-2 text-sm">
          <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level <= 0} onClick={() => restart(level - 1)} aria-label="Easier">◂</button>
          <span className="font-extrabold text-green-dark">🌱 Level {level + 1}/{DECOY_COUNTS.length}</span>
          <span className="text-muted">· {orderLevelLabel(level)}</span>
          <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level >= ORDER_MAX} onClick={() => restart(level + 1)} aria-label="Harder">▸</button>
        </div>
      </div>
      <Run key={`${level}:${runKey}`} memory={memory} chunk={chunk} level={level} onFinish={onFinish} onAgain={restart} />
    </div>
  )
}

function Run({ memory, chunk, level, onFinish, onAgain }: {
  memory: Memory
  chunk: Chunk
  level: number
  onFinish: (s: Summary, durationMs: number) => Outcome
  onAgain: (level: number) => void
}) {
  const verses = chunk.segments.map((seg) => ({ seg, words: seg.text.split(/\s+/).filter(isScorable) }))
  const pool = memory.chunks.flatMap((c) => c.segments.flatMap((s) => s.text.split(/\s+/)))

  const makeRound = (vi: number): Round => {
    const words = verses[vi].words
    const real: Chip[] = words.map((text, i) => ({ id: `${vi}:${i}`, text, decoy: false }))
    const decoys: Chip[] = pickDecoys(pool, words, DECOY_COUNTS[level]).map((text, i) => ({ id: `${vi}:d${i}`, text, decoy: true }))
    const chips = [...real, ...decoys]
    const natural = real.map((c) => c.id).join()
    const bank = shuffleUnsolved(chips.map((c) => c.id), (a) => a.filter((x) => !x.includes(':d')).join() === natural)
    return { chips, bank, placed: [], status: 'building', marks: [], firstCorrect: null, shown: false }
  }

  const [vi, setVi] = useState(0)
  const [round, setRound] = useState<Round>(() => makeRound(0))
  const [done, setDone] = useState<{ score: number; words: number; shown: boolean }[]>([])
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const startedAt = useRef(Date.now())
  const cardRef = useRef<HTMLDivElement>(null)

  const finished = summary !== null
  const chipById = new Map(round.chips.map((c) => [c.id, c]))
  const words = verses[vi]?.words ?? []

  useEffect(() => { cardRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, [vi])

  const place = (cid: string) => {
    if (round.status === 'correct' || round.placed.includes(cid) || round.placed.length >= words.length) return
    setRound({ ...round, placed: [...round.placed, cid], status: 'building', marks: [] })
  }
  const unplace = (cid: string) => {
    if (round.status === 'correct') return
    setRound({ ...round, placed: round.placed.filter((x) => x !== cid), status: 'building', marks: [] })
  }

  const check = () => {
    const texts = round.placed.map((cid) => chipById.get(cid)!.text)
    const marks = markOrder(words, texts)
    const right = marks.filter(Boolean).length
    setRound({
      ...round,
      marks,
      firstCorrect: round.firstCorrect ?? right,
      status: isSolved(marks, words.length) ? 'correct' : 'wrong',
    })
  }

  const show = () => {
    setRound({ ...round, placed: words.map((_, i) => `${vi}:${i}`), marks: words.map(() => true), status: 'correct', shown: true })
  }

  const next = () => {
    const entry = { score: verseScore(round.firstCorrect ?? 0, words.length, round.shown), words: words.length, shown: round.shown }
    const all = [...done, entry]
    setDone(all)
    if (vi + 1 < verses.length) {
      setVi(vi + 1)
      setRound(makeRound(vi + 1))
    } else {
      const sum: Summary = { score: runScore(all), shown: all.filter((v) => v.shown).length, verses: all.length }
      setSummary(sum)
      setOutcome(onFinish(sum, Date.now() - startedAt.current))
    }
  }

  const pct = summary ? Math.round(summary.score * 100) : 0
  const passed = summary ? summary.score >= PASS : false
  const progressPct = Math.round(((finished ? verses.length : vi) / verses.length) * 100)
  const full = round.placed.length === words.length

  const chipClass = (kind: 'bank' | 'ok' | 'bad' | 'plain') =>
    `card px-3 py-2 text-lg font-bold ${
      kind === 'ok' ? '!border-green !bg-green-soft !shadow-[0_3px_0_var(--color-green)]'
      : kind === 'bad' ? '!border-red !bg-red/10 !text-red !shadow-[0_3px_0_var(--color-red)]'
      : ''
    }`

  return (
    <>
      <div className="h-3 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-green transition-all" style={{ width: `${progressPct}%` }} />
      </div>
      {!finished && <p className="text-sm text-muted">Tap the words in the right order. Tap a placed word to take it back.</p>}

      <div className="flex flex-col gap-3">
        {verses.map(({ seg }, i) => {
          if (!finished && i > vi) return null
          const isCurrent = !finished && i === vi
          if (!isCurrent) {
            return (
              <div key={seg.id} className="card bg-snow p-3 leading-8 text-muted">
                <sup className="mr-2 font-black text-blue">{seg.chapter}:{seg.verse}</sup>{seg.text}
              </div>
            )
          }
          return (
            <div key={seg.id} ref={cardRef} className="flex scroll-mt-4 flex-col gap-3">
              <div className="text-sm font-black text-blue">{seg.chapter}:{seg.verse}</div>
              {/* answer area */}
              <div className="card flex min-h-20 flex-wrap content-start gap-2 p-3">
                {round.placed.length === 0 && <span className="m-auto text-muted">Build the verse here</span>}
                {round.placed.map((cid, pi) => {
                  const chip = chipById.get(cid)!
                  const kind = round.status === 'correct' ? 'ok' : round.marks.length ? (round.marks[pi] ? 'ok' : 'bad') : 'plain'
                  return (
                    <motion.button key={cid} layoutId={`${memory.id}:${cid}`} transition={spring} onClick={() => unplace(cid)} className={chipClass(kind)}>
                      {chip.text}
                    </motion.button>
                  )
                })}
              </div>
              {/* word bank */}
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {round.bank.map((cid) => {
                  const chip = chipById.get(cid)!
                  return round.placed.includes(cid) ? (
                    <div key={cid} className="rounded-2xl border-2 border-line bg-snow px-3 py-2 text-lg font-bold opacity-60" aria-hidden>
                      <span className="invisible">{chip.text}</span>
                    </div>
                  ) : (
                    <motion.button key={cid} layoutId={`${memory.id}:${cid}`} transition={spring} onClick={() => place(cid)} className={chipClass('bank')}>
                      {chip.text}
                    </motion.button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      <div className={`fixed inset-x-0 bottom-0 z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${
        finished ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bg-red/10')
        : round.status === 'correct' ? 'border-green-soft bg-green-soft'
        : round.status === 'wrong' ? 'border-red/20 bg-red/10'
        : 'border-line bg-white'}`}>
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          {finished && summary && outcome ? (
            <>
              <div className={`min-w-0 ${passed ? 'text-green-dark' : 'text-red'}`}>
                <div className="text-xl font-black">{outcome.change === 'up' ? '🌱 Level up!' : passed ? 'Great job!' : 'Keep going!'} {pct}%</div>
                <div className="text-sm">
                  {summary.verses} verse{summary.verses > 1 ? 's' : ''}
                  {summary.shown ? ` · ${summary.shown} shown` : ''}
                  {outcome.change === 'down' ? ' · easier next time' : ''}
                  {outcome.change === 'up' ? ` · next: ${orderLevelLabel(outcome.level)}` : ''}
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <button className="btn btn-ghost" onClick={() => onAgain(outcome.level)}>Again</button>
                <Link to={`/memory/${memory.id}`} className="btn">Done</Link>
              </div>
            </>
          ) : round.status === 'correct' ? (
            <>
              <div className="text-xl font-black text-green-dark">{round.shown ? 'Here it is' : 'Correct!'}</div>
              <button className="btn" onClick={next}>{vi + 1 < verses.length ? 'Continue' : 'Finish'}</button>
            </>
          ) : (
            <>
              <div>
                <button className="btn btn-ghost" onClick={show}>👁 Show</button>
              </div>
              <div className="flex items-center gap-3">
                {round.status === 'wrong' && <span className="text-sm font-black text-red">Not quite — fix the red words</span>}
                <button className="btn" disabled={!full} onClick={check}>Check</button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
