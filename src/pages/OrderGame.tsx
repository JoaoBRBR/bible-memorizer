import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useCoachParams, useContinue, recordPlay } from '../lib/learning'
import type { SegmentScore } from '../lib/segments'
import { db, newId, type Chunk, type Memory } from '../lib/db'
import { isScorable, nextLevel } from '../lib/fade'
import {
  DECOY_COUNTS, ORDER_MAX, isSolved, markOrder, orderLevelLabel, pickDecoys, runScore, shuffleUnsolved, verseScore,
} from '../lib/order'
import { normalize } from '../lib/typing'

const PASS = 0.85
const spring = { type: 'spring', stiffness: 520, damping: 38 } as const

interface Chip { id: string; text: string; decoy: boolean }
interface Round {
  chips: Chip[]
  bank: string[] // chip ids in display order (placed ones keep a ghost slot)
  placed: string[]
  status: 'building' | 'wrong' | 'correct'
  marks: boolean[]
  firstCorrect: number | null // right words when the verse was first completely filled in
  shown: boolean
  hints: number
  hinted: string[] // chip ids placed by a hint
}
interface Summary { score: number; shown: number; hints: number; verses: number; weak: string[]; segments: SegmentScore[] }
interface Outcome { level: number; change: 'up' | 'down' | 'same' }

export default function OrderGame() {
  const { id = '', chunkId = '' } = useParams()
  return <OrderPage key={`${id}:${chunkId}`} id={id} chunkId={chunkId} />
}

function OrderPage({ id, chunkId }: { id: string; chunkId: string }) {
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const progress = useLiveQuery(() => db.progress.get(`${chunkId}:order`).then((p) => p ?? null), [chunkId])
  const { coached, stage, forcedLevel } = useCoachParams()
  const [level, setLevel] = useState<number | null>(null)
  const [runKey, setRunKey] = useState(0)

  useEffect(() => {
    if (progress !== undefined && level === null) setLevel(forcedLevel ?? progress?.level ?? 0)
  }, [progress, level, forcedLevel])

  if (memory === undefined || progress === undefined || level === null) return <p className="text-muted">Loading…</p>
  const chunk = memory?.chunks.find((c) => c.id === chunkId)
  if (!memory || !chunk) return (
    <div className="flex flex-col gap-3"><Link to="/" className="text-blue">← Home</Link><p className="text-red">Chunk not found.</p></div>
  )

  const restart = (l: number) => { setLevel(Math.min(Math.max(l, 0), ORDER_MAX)); setRunKey((k) => k + 1) }

  const onFinish = async (summary: Summary, durationMs: number): Promise<Outcome> => {
    const now = Date.now()
    void db.attempts.add({
      id: newId(), memoryId: memory.id, chunkId: chunk.id, game: 'order',
      accuracy: summary.score, wpm: 0, durationMs, hinted: summary.shown + summary.hints > 0, weakSegments: summary.weak, at: now,
    })
    const played = await recordPlay(
      { memoryId: memory.id, chunkId: chunk.id, game: 'order', level, segments: summary.segments, score: summary.score },
      coached ? { stage } : null,
    )
    if (coached) return { level, change: played?.change ?? 'same' }
    const out = nextLevel(level, summary.score, ORDER_MAX)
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
        {coached ? (
          <p className="mt-1 text-sm text-muted">Picked for you · {orderLevelLabel(level)}</p>
        ) : (
        <div className="mt-2 flex items-center gap-2 text-sm">
          <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level <= 0} onClick={() => restart(level - 1)} aria-label="Easier">◂</button>
          <span className="font-extrabold text-green-dark">🌱 Level {level + 1}/{DECOY_COUNTS.length}</span>
          <span className="text-muted">· {orderLevelLabel(level)}</span>
          <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level >= ORDER_MAX} onClick={() => restart(level + 1)} aria-label="Harder">▸</button>
        </div>
        )}
      </div>
      <Run key={`${level}:${runKey}`} memory={memory} chunk={chunk} level={level} coached={coached} onFinish={onFinish} onAgain={restart} />
    </div>
  )
}

function Run({ memory, chunk, level, coached, onFinish, onAgain }: {
  memory: Memory
  chunk: Chunk
  level: number
  coached: boolean
  onFinish: (s: Summary, durationMs: number) => Promise<Outcome>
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
    return { chips, bank, placed: [], status: 'building', marks: [], firstCorrect: null, shown: false, hints: 0, hinted: [] }
  }

  const [vi, setVi] = useState(0)
  const [round, setRound] = useState<Round>(() => makeRound(0))
  const [done, setDone] = useState<{ segId: string; score: number; words: number; shown: boolean; hints: number; weak: boolean }[]>([])
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const startedAt = useRef(Date.now())
  const goNext = useContinue(memory.id)
  const cardRef = useRef<HTMLDivElement>(null)

  const finished = summary !== null
  const chipById = new Map(round.chips.map((c) => [c.id, c]))
  const words = verses[vi]?.words ?? []

  useEffect(() => { cardRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, [vi])

  /** New round state for `placed`; once every slot is filled the verse is judged straight away. */
  const settleRound = (r: Round, placed: string[]): Round => {
    const base: Round = { ...r, placed, marks: [], status: 'building' }
    if (placed.length !== words.length) return base
    const marks = markOrder(words, placed.map((cid) => chipById.get(cid)!.text))
    return {
      ...base,
      marks,
      firstCorrect: r.firstCorrect ?? marks.filter(Boolean).length,
      status: isSolved(marks, words.length) ? 'correct' : 'wrong',
    }
  }

  const place = (cid: string) => {
    if (round.status === 'correct' || round.placed.includes(cid) || round.placed.length >= words.length) return
    setRound(settleRound(round, [...round.placed, cid]))
  }
  const unplace = (cid: string) => {
    if (round.status === 'correct') return
    setRound(settleRound(round, round.placed.filter((x) => x !== cid)))
  }

  /** Place the next correct word (taking back anything wrong that is in the way). Costs a point. */
  const hint = () => {
    if (round.status === 'correct') return
    const marks = markOrder(words, round.placed.map((cid) => chipById.get(cid)!.text))
    const wrongAt = marks.indexOf(false)
    const k = wrongAt === -1 ? marks.length : wrongAt
    if (k >= words.length) return
    const keep = round.placed.slice(0, k)
    const chip = round.chips.find((c) => !c.decoy && !keep.includes(c.id) && normalize(c.text) === normalize(words[k]))
    if (!chip) return
    setRound(settleRound({ ...round, hints: round.hints + 1, hinted: [...round.hinted, chip.id] }, [...keep, chip.id]))
  }

  const show = () => {
    setRound({ ...round, placed: words.map((_, i) => `${vi}:${i}`), marks: words.map(() => true), status: 'correct', shown: true })
  }

  const next = () => {
    const score = verseScore(round.firstCorrect ?? 0, words.length, round.shown, round.hints)
    const entry = {
      segId: verses[vi].seg.id, score, words: words.length, shown: round.shown, hints: round.hints,
      weak: round.shown || round.hints > 0 || score < 1,
    }
    const all = [...done, entry]
    setDone(all)
    if (vi + 1 < verses.length) {
      setVi(vi + 1)
      setRound(makeRound(vi + 1))
    } else {
      const sum: Summary = {
        score: runScore(all), shown: all.filter((v) => v.shown).length, hints: all.reduce((n, v) => n + v.hints, 0),
        verses: all.length, weak: all.filter((v) => v.weak).map((v) => v.segId),
        segments: all.map((v) => ({ segId: v.segId, score: v.score })),
      }
      setSummary(sum)
      void onFinish(sum, Date.now() - startedAt.current).then(setOutcome)
    }
  }

  // A verse built correctly (without peeking at the answer) turns green and moves on by itself.
  const nextRef = useRef(next)
  nextRef.current = next
  useEffect(() => {
    if (finished || round.status !== 'correct' || round.shown) return
    const t = window.setTimeout(() => nextRef.current(), 900)
    return () => window.clearTimeout(t)
  }, [finished, round.status, round.shown, vi])

  const pct = summary ? Math.round(summary.score * 100) : 0
  const passed = summary ? summary.score >= PASS : false
  const progressPct = Math.round(((finished ? verses.length : vi) / verses.length) * 100)
  const weakIds = new Set(done.filter((d) => d.weak).map((d) => d.segId))

  const chipClass = (kind: 'bank' | 'ok' | 'bad' | 'plain' | 'hint') =>
    `card px-3 py-2 text-lg font-bold ${
      kind === 'ok' ? '!border-green !bg-green-soft !shadow-[0_3px_0_var(--color-green)]'
      : kind === 'bad' ? '!border-red !bg-red/10 !text-red !shadow-[0_3px_0_var(--color-red)]'
      : kind === 'hint' ? '!border-gold !bg-gold/20 !shadow-[0_3px_0_var(--color-gold)]'
      : ''
    }`

  return (
    <>
      <div className="h-3 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-green transition-all" style={{ width: `${progressPct}%` }} />
      </div>
      {!finished && <p className="text-sm text-muted">Tap the words in the right order, and the verse checks itself. Tap a placed word to take it back. Hints and Show cost points and bring the verse back sooner.</p>}

      <div className="flex flex-col gap-3">
        {verses.map(({ seg }, i) => {
          if (!finished && i > vi) return null
          const isCurrent = !finished && i === vi
          if (!isCurrent) {
            return (
              <div key={seg.id} className={`card bg-snow p-3 leading-8 text-muted ${weakIds.has(seg.id) ? '!border-gold' : ''}`}>
                <sup className="mr-2 font-black text-blue">{seg.chapter}:{seg.verse}</sup>{seg.text}
                {weakIds.has(seg.id) && <span className="ml-2 text-sm" title="You needed help here: it will come back sooner">💡</span>}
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
                  const good = round.status === 'correct' || (round.marks.length > 0 && round.marks[pi])
                  const kind = round.hinted.includes(cid) && (good || !round.marks.length) ? 'hint'
                    : good ? 'ok' : round.marks.length ? 'bad' : 'plain'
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
                  {summary.hints ? ` · ${summary.hints} hint${summary.hints > 1 ? 's' : ''}` : ''}
                  {summary.shown ? ` · ${summary.shown} shown` : ''}
                  {outcome.change === 'down' ? ' · easier next time' : ''}
                  {outcome.change === 'up' ? (coached ? ' · harder next time' : ` · next: ${orderLevelLabel(outcome.level)}`) : ''}
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                {coached ? (
                  <>
                    <Link to={`/memory/${memory.id}`} className="btn btn-ghost">Path</Link>
                    <button className="btn" onClick={() => void goNext()}>Continue</button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-ghost" onClick={() => onAgain(outcome.level)}>Again</button>
                    <Link to={`/memory/${memory.id}`} className="btn">Done</Link>
                  </>
                )}
              </div>
            </>
          ) : round.status === 'correct' ? (
            <>
              <div className="text-xl font-black text-green-dark">{round.shown ? 'Here it is' : round.hints ? 'Done (with help)' : 'Correct!'}</div>
              <button className="btn" onClick={next}>{vi + 1 < verses.length ? 'Continue' : 'Finish'}</button>
            </>
          ) : (
            <>
              <button className="btn btn-ghost !px-3 !py-2 !text-xs" onClick={show}>👁 Show</button>
              <div className="flex items-center gap-3">
                {round.status === 'wrong' && <span className="text-sm font-black text-red">Not quite: fix the red words</span>}
                <button className="btn btn-blue" onClick={hint}>💡 Hint</button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
