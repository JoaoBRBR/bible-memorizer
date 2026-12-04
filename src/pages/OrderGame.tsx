import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Link } from '../lib/nav'
import { showPath } from '../lib/viewState'
import { exitTarget } from '../lib/navPlan'
import { useCoachParams, useContinue, recordPlay } from '../lib/learning'
import type { SegmentScore } from '../lib/segments'
import { db, newId, type Chunk, type MarkRecord, type Memory } from '../lib/db'
import { EndSound, playSound } from '../lib/sound'
import { chunkOf } from '../lib/scope'
import { afterOrderVerse, markedIndices, saveMarks, useMarks } from '../lib/marks'
import PaceNote from '../components/PaceNote'
import { RetryBanner, RetryButton } from '../components/Retry'
import { restrictChunk, weakIds } from '../lib/retry'
import Tip from '../components/Tip'
import { useT } from '../lib/i18n'
import { isScorable, nextLevel } from '../lib/fade'
import {
  DECOY_COUNTS, ORDER_MAX, orderGapCount, orderLevelLabel, pickDecoys, pickVerseGaps, runScore, shuffleUnsolved, verseScore,
} from '../lib/order'
import { normalize } from '../lib/typing'
import { keepVisible } from '../lib/viewport'
import { emojiForHiddenWord, emojiForVisibleWord } from '../lib/emojiCue'
import { useSettings } from '../store'

const PASS = 0.85
const spring = { type: 'spring', stiffness: 520, damping: 38 } as const

interface Chip { id: string; text: string; decoy: boolean }
interface Round {
  gapIdx: number[] // word indices of this verse that are gaps (the rest are already in place)
  chips: Chip[]
  bank: string[] // chip ids in display order (placed ones keep a ghost slot)
  filled: Record<number, string> // gap word index -> chip id
  status: 'building' | 'wrong' | 'correct'
  marks: Record<number, boolean> // gap word index -> right word?
  firstCorrect: number | null // right gaps when every gap was first filled in
  shown: boolean
  hints: number
  hinted: string[] // chip ids placed by a hint
}
interface Summary { score: number; shown: number; hints: number; verses: number; weak: string[]; segments: SegmentScore[]; units: number }
interface Outcome { level: number; change: 'up' | 'down' | 'same' }

export default function OrderGame() {
  const { id = '', chunkId = '' } = useParams()
  return <OrderPage key={`${id}:${chunkId}`} id={id} chunkId={chunkId} />
}

function OrderPage({ id, chunkId }: { id: string; chunkId: string }) {
  const t = useT()
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const progress = useLiveQuery(() => db.progress.get(`${chunkId}:order`).then((p) => p ?? null), [chunkId])
  const marks = useMarks(id)
  const { coached: coachedParam, retry, only, stage, forcedLevel } = useCoachParams()
  const coached = coachedParam || retry
  const [level, setLevel] = useState<number | null>(null)
  const [runKey, setRunKey] = useState(0)

  useEffect(() => {
    if (progress !== undefined && level === null) setLevel(forcedLevel ?? progress?.level ?? 0)
  }, [progress, level, forcedLevel])

  if (memory === undefined || progress === undefined || marks === undefined || level === null) return <p className="text-muted">{t('Loading…')}</p>
  const rawChunk = chunkOf(memory, chunkId)
  const chunk = rawChunk && restrictChunk(rawChunk, only)
  if (!memory || !chunk) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Chunk not found.')}</p></div>
  )

  const restart = (l: number) => { setLevel(Math.min(Math.max(l, 0), ORDER_MAX)); setRunKey((k) => k + 1) }

  const onFinish = async (summary: Summary, durationMs: number): Promise<Outcome> => {
    if (retry) return { level, change: 'same' } // a retry is only practice
    const now = Date.now()
    void db.attempts.add({
      id: newId(), memoryId: memory.id, chunkId: chunk.id, game: 'order',
      accuracy: summary.score, wpm: 0, durationMs, hinted: summary.shown + summary.hints > 0, weakSegments: summary.weak, words: summary.units, at: now,
    })
    const played = await recordPlay(
      { memoryId: memory.id, chunkId: chunk.id, game: 'order', level, segments: summary.segments, score: summary.score, durationMs, units: summary.units },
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
        <Link to={exitTarget(memory.id)} className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
        <p className="text-sm uppercase tracking-widest text-muted">{t('Word order')}</p>
      </div>
      <div>
        <h1 className="text-2xl font-black">{chunk.title}</h1>
        <RetryBanner />
        {coached ? (
          <p className="mt-1 text-sm text-muted">{t('Picked for you')} · {orderLevelLabel(level, t)}</p>
        ) : (
        <div className="mt-2 flex items-center gap-2 text-sm">
          <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level <= 0} onClick={() => restart(level - 1)} aria-label={t('Easier')}>◂</button>
          <span className="font-extrabold text-green-dark">🌱 {t('Level')} {level + 1}/{DECOY_COUNTS.length}</span>
          <span className="text-muted">· {orderLevelLabel(level, t)}</span>
          <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level >= ORDER_MAX} onClick={() => restart(level + 1)} aria-label={t('Harder')}>▸</button>
        </div>
        )}
      </div>
      <Run key={`${level}:${runKey}`} memory={memory} chunk={chunk} level={level} coached={coached} marks={marks} trackMarks={!retry} onFinish={onFinish} onAgain={restart} />
    </div>
  )
}

function Run({ memory, chunk, level, coached, marks, trackMarks, onFinish, onAgain }: {
  memory: Memory
  chunk: Chunk
  level: number
  coached: boolean
  /** Words the user marked as missed: they become gaps first. */
  marks: Map<string, MarkRecord>
  /** Perfect rounds slowly forgive marks; a retry shouldn't count. */
  trackMarks: boolean
  onFinish: (s: Summary, durationMs: number) => Promise<Outcome>
  onAgain: (level: number) => void
}) {
  const t = useT()
  const verses = chunk.segments.map((seg) => ({ seg, words: seg.text.split(/\s+/).filter(isScorable) }))
  const pool = memory.chunks.flatMap((c) => c.segments.flatMap((s) => s.text.split(/\s+/)))

  const makeRound = (vi: number): Round => {
    const words = verses[vi].words
    const gapIdx = pickVerseGaps(words, orderGapCount(level, words.length), `${chunk.id}:${vi}`, markedIndices(marks.get(verses[vi].seg.id)))
    const real: Chip[] = gapIdx.map((wi) => ({ id: `${vi}:${wi}`, text: words[wi], decoy: false }))
    const decoys: Chip[] = pickDecoys(pool, words, DECOY_COUNTS[level]).map((text, i) => ({ id: `${vi}:d${i}`, text, decoy: true }))
    const chips = [...real, ...decoys]
    const natural = real.map((c) => c.id).join()
    const bank = shuffleUnsolved(chips.map((c) => c.id), (a) => a.filter((x) => !x.includes(':d')).join() === natural)
    return { gapIdx, chips, bank, filled: {}, status: 'building', marks: {}, firstCorrect: null, shown: false, hints: 0, hinted: [] }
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
  // A verse built right, or wrong, answers with a sound (not when you asked to be shown).
  useEffect(() => {
    if (round.status === 'correct' && !round.shown) playSound('correct')
    else if (round.status === 'wrong') playSound('wrong')
  }, [round.status]) // eslint-disable-line react-hooks/exhaustive-deps
  const chipById = new Map(round.chips.map((c) => [c.id, c]))
  const words = verses[vi]?.words ?? []

  useEffect(() => { keepVisible(cardRef.current, 260) }, [vi])

  const gapIdx = round.gapIdx
  const emojiMode = useSettings((s) => s.emojiMode)
  const emojiHelped = round.hints > 0 || round.shown
  const focus = markedIndices(marks.get(verses[vi]?.seg.id ?? ''))
  const slotOf = (cid: string) => gapIdx.find((wi) => round.filled[wi] === cid)
  const isRight = (wi: number, filled: Record<number, string> = round.filled) => {
    const cid = filled[wi]
    return cid !== undefined && normalize(chipById.get(cid)!.text) === normalize(words[wi])
  }
  const nextEmpty = gapIdx.find((wi) => !(wi in round.filled))

  /** New round state for `filled`; once every gap is filled the verse is judged straight away. */
  const settleRound = (r: Round, filled: Record<number, string>): Round => {
    const base: Round = { ...r, filled, marks: {}, status: 'building' }
    if (!gapIdx.every((wi) => wi in filled)) return base
    const marks: Record<number, boolean> = {}
    for (const wi of gapIdx) marks[wi] = isRight(wi, filled)
    const right = gapIdx.filter((wi) => marks[wi]).length
    return { ...base, marks, firstCorrect: r.firstCorrect ?? right, status: right === gapIdx.length ? 'correct' : 'wrong' }
  }

  /** A tapped word goes into the first empty gap. */
  const place = (cid: string) => {
    if (round.status === 'correct' || slotOf(cid) !== undefined || nextEmpty === undefined) return
    setRound(settleRound(round, { ...round.filled, [nextEmpty]: cid }))
  }
  const unplace = (wi: number) => {
    if (round.status === 'correct') return
    const filled = { ...round.filled }
    delete filled[wi]
    setRound(settleRound(round, filled))
  }

  /** Fill the first empty or wrong gap with its right word (taking it back from a wrong gap if needed). Costs a point. */
  const hint = () => {
    if (round.status === 'correct') return
    const wi = gapIdx.find((g) => !isRight(g))
    if (wi === undefined) return
    const want = normalize(words[wi])
    const chip = round.chips.find((c) => {
      if (c.decoy || normalize(c.text) !== want) return false
      const at = slotOf(c.id)
      return at === undefined || !isRight(at)
    })
    if (!chip) return
    const filled = { ...round.filled }
    const from = slotOf(chip.id)
    if (from !== undefined) delete filled[from]
    filled[wi] = chip.id
    setRound(settleRound({ ...round, hints: round.hints + 1, hinted: [...round.hinted, chip.id] }, filled))
  }

  const show = () => {
    const filled: Record<number, string> = {}
    const marks: Record<number, boolean> = {}
    for (const wi of gapIdx) { filled[wi] = `${vi}:${wi}`; marks[wi] = true }
    setRound({ ...round, filled, marks, status: 'correct', shown: true })
  }

  const next = () => {
    const score = verseScore(round.firstCorrect ?? 0, gapIdx.length, round.shown, round.hints)
    const entry = {
      segId: verses[vi].seg.id, score, words: gapIdx.length, shown: round.shown, hints: round.hints,
      weak: round.shown || round.hints > 0 || score < 1,
    }
    const all = [...done, entry]
    setDone(all)
    const rec = marks.get(entry.segId)
    if (trackMarks && rec) {
      const perfect = score === 1 && !round.shown && round.hints === 0
      void saveMarks(memory.id, entry.segId, afterOrderVerse(rec.words, gapIdx, perfect))
    }
    if (vi + 1 < verses.length) {
      setVi(vi + 1)
      setRound(makeRound(vi + 1))
    } else {
      const sum: Summary = {
        score: runScore(all), shown: all.filter((v) => v.shown).length, hints: all.reduce((n, v) => n + v.hints, 0),
        verses: all.length, weak: all.filter((v) => v.weak).map((v) => v.segId),
        segments: all.map((v) => ({ segId: v.segId, score: v.score })),
        units: all.reduce((n, v) => n + v.words, 0),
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
      {outcome && summary && <EndSound passed={summary.score >= PASS} levelUp={outcome.change === 'up'} />}
      <div className="h-3 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-green transition-all" style={{ width: `${progressPct}%` }} />
      </div>
      {!finished && <Tip id="order">{t('Fill the gaps with the missing words, in the right places. The verse checks itself when the last gap is filled. Tap a placed word to take it back. Hints and Show cost points and bring the verse back sooner.')}</Tip>}

      <div className="flex flex-col gap-3">
        {verses.map(({ seg }, i) => {
          if (!finished && i > vi) return null
          const isCurrent = !finished && i === vi
          if (!isCurrent) {
            return (
              <div key={seg.id} className={`card bg-snow p-3 leading-8 text-muted ${weakIds.has(seg.id) ? '!border-gold' : ''}`}>
                <sup className="mr-2 font-black text-blue">{seg.chapter}:{seg.verse}</sup>{seg.text}
                {weakIds.has(seg.id) && <span className="ml-2 text-sm" title={t('You needed help here: it will come back sooner')}>💡</span>}
              </div>
            )
          }
          return (
            <div key={seg.id} ref={cardRef} className="flex scroll-mt-4 flex-col gap-3">
              <div className="text-sm font-black text-blue">{seg.chapter}:{seg.verse}</div>
              {/* the verse: words already in place, and the gaps to fill */}
              <div className="card flex flex-wrap items-center gap-x-2 gap-y-2 p-3 text-lg font-bold">
                {words.map((w, wi) => {
                  const emoji = seg.emojis?.[wi]
                  if (!gapIdx.includes(wi)) {
                    const e = emoji && emojiForVisibleWord(emojiMode) ? emoji : undefined
                    return <span key={wi} className="px-1 py-2">{e ? <ruby>{w}<rp>(</rp><rt className="text-[0.7em] leading-none">{e}</rt><rp>)</rp></ruby> : w}</span>
                  }
                  const cid = round.filled[wi]
                  if (cid === undefined) {
                    return (
                      <span
                        key={wi}
                        aria-label={t('Gap')}
                        className={`inline-flex h-11 min-w-16 items-center justify-center rounded-xl border-2 border-dashed text-2xl ${wi === nextEmpty ? 'border-blue bg-blue-soft' : focus.includes(wi) ? 'border-gold bg-snow' : 'border-line bg-snow'}`}
                      >
                        {emoji && emojiForHiddenWord(emojiMode, level >= 4, emojiHelped) ? emoji : null}
                      </span>
                    )
                  }
                  const chip = chipById.get(cid)!
                  const bad = round.marks[wi] === false
                  const good = round.status === 'correct' || round.marks[wi] === true
                  const kind = round.hinted.includes(cid) && !bad ? 'hint' : good ? 'ok' : bad ? 'bad' : 'plain'
                  return (
                    <motion.button key={cid} layoutId={`${memory.id}:${cid}`} transition={spring} onClick={() => unplace(wi)} className={chipClass(kind)}>
                      {chip.text}
                    </motion.button>
                  )
                })}
              </div>
              {/* word bank */}
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {round.bank.map((cid) => {
                  const chip = chipById.get(cid)!
                  return slotOf(cid) !== undefined ? (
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

      <div className={`fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${
        finished ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bar-bad')
        : round.status === 'correct' ? 'border-green-soft bg-green-soft'
        : round.status === 'wrong' ? 'border-red/20 bar-bad'
        : 'border-line bg-surface'}`}>
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3">
          {finished && summary && outcome ? (
            <>
              <div className={`min-w-0 ${passed ? 'text-green-dark' : 'text-red'}`}>
                <div className="text-xl font-black">{outcome.change === 'up' ? `🌱 ${t('Level up!')}` : passed ? t('Great job!') : t('Keep going!')} {pct}%</div>
                <div className="text-sm">
                  {t(summary.verses === 1 ? '{n} verse' : '{n} verses', { n: summary.verses })}
                  {summary.hints ? ` · ${t(summary.hints === 1 ? '{n} hint' : '{n} hints', { n: summary.hints })}` : ''}
                  {summary.shown ? ` · ${t('{n} shown', { n: summary.shown })}` : ''}
                  {outcome.change === 'down' ? ` · ${t('easier next time')}` : ''}
                  {outcome.change === 'up' ? (coached ? ` · ${t('harder next time')}` : ` · ${t('next: {level}', { level: orderLevelLabel(outcome.level, t) })}`) : ''}
                </div>
                <PaceNote />
                <RetryButton ids={summary.weak} level={level} />
              </div>
              <div className="flex w-full gap-2 [&>*]:flex-1 sm:w-auto sm:[&>*]:flex-none">
                {coached ? (
                  <>
                    <Link to={`/memory/${memory.id}`} onClick={() => showPath(memory.id)} className="btn btn-ghost">{t('Path')}</Link>
                    <button className="btn" onClick={() => void goNext()}>{t('Continue')}</button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-ghost" onClick={() => onAgain(outcome.level)}>{t('Again')}</button>
                    <Link to={exitTarget(memory.id)} className="btn">{t('Done')}</Link>
                  </>
                )}
              </div>
            </>
          ) : round.status === 'correct' ? (
            <>
              <div className="text-xl font-black text-green-dark">{round.shown ? t('Here it is') : round.hints ? t('Done (with help)') : t('Correct!')}</div>
              <button className="btn" onClick={next}>{vi + 1 < verses.length ? t('Continue') : t('Finish')}</button>
            </>
          ) : (
            <>
              <button className="btn btn-ghost !px-3 !py-2 !text-xs" onClick={show}>👁 {t('Show')}</button>
              <div className="flex items-center gap-3">
                {round.status === 'wrong' && <span className="text-sm font-black text-red">{t('Not quite: fix the red words')}</span>}
                <button className="btn btn-blue" onClick={hint}>💡 {t('Hint')}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
