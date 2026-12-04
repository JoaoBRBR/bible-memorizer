import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import GameBadge from '../components/GameBadge'
import PaceNote from '../components/PaceNote'
import { RetryBanner, RetryButton } from '../components/Retry'
import Tip from '../components/Tip'
import { CHOOSE_MAX, chooseLevelLabel, chooseOptionCount, chooseOptions, chooseScore } from '../lib/choose'
import { db, type Chunk, type MarkRecord, type Memory } from '../lib/db'
import { emojiForHiddenWord, emojiForVisibleWord } from '../lib/emojiCue'
import { isScorable, nextLevel } from '../lib/fade'
import { useT } from '../lib/i18n'
import { finishRun, useContinue, useCoachParams } from '../lib/learning'
import { afterOrderVerse, markedIndices, saveMarks, useMarks } from '../lib/marks'
import { Link } from '../lib/nav'
import { exitTarget } from '../lib/navPlan'
import { orderGapCount, pickVerseGaps, runScore } from '../lib/order'
import { restrictChunk } from '../lib/retry'
import { chunkOf } from '../lib/scope'
import { EndSound, playSound } from '../lib/sound'
import { normalize } from '../lib/typing'
import { keepVisible } from '../lib/viewport'
import { showPath } from '../lib/viewState'
import { useSettings } from '../store'

const PASS = 0.85

interface Done { segId: string; score: number; words: number; shown: boolean; hints: number; weak: boolean }
interface Summary { score: number; shown: number; hints: number; verses: number; weak: string[]; segments: { segId: string; score: number }[]; units: number }
interface Outcome { level: number; change: 'up' | 'down' | 'same' }

export default function ChooseGame() {
  const { id = '', chunkId = '' } = useParams()
  return <ChoosePage key={`${id}:${chunkId}`} id={id} chunkId={chunkId} />
}

function ChoosePage({ id, chunkId }: { id: string; chunkId: string }) {
  const t = useT()
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const progress = useLiveQuery(() => db.progress.get(`${chunkId}:choose`).then((p) => p ?? null), [chunkId])
  const marks = useMarks(id)
  const { coached: coachedParam, retry, only, stage, forcedLevel } = useCoachParams()
  const coached = coachedParam || retry
  const [level, setLevel] = useState<number | null>(null)
  const [runKey, setRunKey] = useState(0)

  useEffect(() => {
    if (progress !== undefined && level === null) setLevel(Math.min(forcedLevel ?? progress?.level ?? 0, CHOOSE_MAX))
  }, [progress, level, forcedLevel])

  if (memory === undefined || progress === undefined || marks === undefined || level === null) return <p className="text-muted">{t('Loading…')}</p>
  const rawChunk = chunkOf(memory, chunkId)
  const chunk = rawChunk && restrictChunk(rawChunk, only)
  if (!memory || !chunk) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Chunk not found.')}</p></div>
  )

  const restart = (l: number) => { setLevel(Math.min(Math.max(l, 0), CHOOSE_MAX)); setRunKey((k) => k + 1) }

  const onFinish = async (summary: Summary, durationMs: number): Promise<Outcome> => {
    if (retry) return { level, change: 'same' } // a retry is only practice
    const now = Date.now()
    const played = await finishRun({
      memoryId: memory.id, chunkId: chunk.id, game: 'choose', level, segments: summary.segments, score: summary.score,
      durationMs, hinted: summary.shown + summary.hints > 0, weak: summary.weak, units: summary.units,
      coached: coachedParam ? { stage } : null,
    })
    if (coached) return { level, change: played?.change ?? 'same' }
    const out = nextLevel(level, summary.score, CHOOSE_MAX)
    void db.progress.put({
      id: `${chunk.id}:choose`, memoryId: memory.id, chunkId: chunk.id, variant: 'choose',
      level: out.level, runs: (progress?.runs ?? 0) + 1, updatedAt: now,
    })
    return out
  }

  return (
    <div className="flex flex-col gap-4 pb-80">
      <div className="flex items-center gap-3">
        <Link to={exitTarget(memory.id)} className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
        {!coached && <p className="text-sm uppercase tracking-widest text-muted">{t('Pick the word')}</p>}
        <GameBadge emoji="🎯" name={t('Pick the word')} />
      </div>
      <div>
        <h1 className="text-2xl font-black">{chunk.title}</h1>
        <RetryBanner />
        {coached ? (
          <p className="mt-1 text-sm text-muted">{retry ? '' : `${t('Picked for you')} · `}{chooseLevelLabel(level, t)}</p>
        ) : (
          <div className="mt-2 flex items-center gap-2 text-sm">
            <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level <= 0} onClick={() => restart(level - 1)} aria-label={t('Easier')}>◂</button>
            <span className="font-extrabold text-green-dark">🌱 {t('Level')} {level + 1}/{CHOOSE_MAX + 1}</span>
            <span className="text-muted">· {chooseLevelLabel(level, t)}</span>
            <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level >= CHOOSE_MAX} onClick={() => restart(level + 1)} aria-label={t('Harder')}>▸</button>
          </div>
        )}
      </div>
      <Run key={`${level}:${runKey}`} memory={memory} chunk={chunk} level={level} coached={coached} marks={marks} trackMarks={!retry} onFinish={onFinish} onAgain={restart} />
    </div>
  )
}

type How = 'ok' | 'late' | 'hint' // a gap filled at the first tap / after a wrong tap / by a hint

function Run({ memory, chunk, level, coached, marks, trackMarks, onFinish, onAgain }: {
  memory: Memory
  chunk: Chunk
  level: number
  coached: boolean
  marks: Map<string, MarkRecord>
  trackMarks: boolean
  onFinish: (s: Summary, durationMs: number) => Promise<Outcome>
  onAgain: (level: number) => void
}) {
  const t = useT()
  const emojiMode = useSettings((s) => s.emojiMode)
  const goNext = useContinue(memory.id)
  const verses = chunk.segments.map((seg) => ({ seg, words: seg.text.split(/\s+/).filter(isScorable) }))
  const pool = memory.chunks.flatMap((c) => c.segments.flatMap((s) => s.text.split(/\s+/)))

  /** Which words of verse `v` are gaps, in reading order. Words marked as missed come first. */
  const planGaps = (v: number) => pickVerseGaps(verses[v].words, orderGapCount(level, verses[v].words.length), `${chunk.id}:${v}`, markedIndices(marks.get(verses[v].seg.id)))

  const [vi, setVi] = useState(0)
  const [gaps, setGaps] = useState<number[]>(() => planGaps(0))
  const [g, setG] = useState(0) // the gap being asked
  const [filled, setFilled] = useState<Record<number, How>>({})
  const [wrong, setWrong] = useState<string[]>([]) // options already tapped wrong for this gap
  const [firstTry, setFirstTry] = useState(0)
  const [hints, setHints] = useState(0)
  const [shown, setShown] = useState(false)
  const [verseDone, setVerseDone] = useState(false)
  const [done, setDone] = useState<Done[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const startedAt = useRef(Date.now())
  const gapRef = useRef<HTMLSpanElement>(null)

  const finished = summary !== null
  const { seg, words } = verses[vi]
  const wi = gaps[g] // word index of the current gap
  const helped = hints > 0 || shown

  // Only a few words to choose from, new for every gap.
  const options = useMemo(
    () => (wi === undefined ? [] : chooseOptions(words[wi], words, pool, chooseOptionCount(level))),
    [vi, g, level, gaps], // eslint-disable-line react-hooks/exhaustive-deps
  )

  useEffect(() => { keepVisible(gapRef.current, 330) }, [vi, g])

  const nextVerse = (first = firstTry, wasShown = shown, hintCount = hints) => {
    const score = chooseScore(first, gaps.length, wasShown)
    const entry: Done = { segId: seg.id, score, words: gaps.length, shown: wasShown, hints: hintCount, weak: wasShown || hintCount > 0 || score < 1 }
    const all = [...done, entry]
    setDone(all)
    const rec = marks.get(seg.id)
    if (trackMarks && rec) void saveMarks(memory.id, seg.id, afterOrderVerse(rec.words, gaps, score === 1 && !wasShown && hintCount === 0))
    if (vi + 1 < verses.length) {
      const nextGaps = planGaps(vi + 1)
      setVi(vi + 1); setGaps(nextGaps); setG(0); setFilled({}); setWrong([]); setFirstTry(0); setHints(0); setShown(false); setVerseDone(false)
      return
    }
    const sum: Summary = {
      score: runScore(all), shown: all.filter((v) => v.shown).length, hints: all.reduce((n, v) => n + v.hints, 0), verses: all.length,
      weak: all.filter((v) => v.weak).map((v) => v.segId), segments: all.map((v) => ({ segId: v.segId, score: v.score })),
      units: all.reduce((n, v) => n + v.words, 0),
    }
    setSummary(sum)
    void onFinish(sum, Date.now() - startedAt.current).then(setOutcome)
  }

  /** The gap `wi` got its word: move to the next gap, or finish the verse. */
  const filledGap = (how: How) => {
    setFilled((f) => ({ ...f, [wi]: how }))
    setWrong([])
    if (g + 1 < gaps.length) { setG(g + 1); playSound('tick'); return }
    playSound('correct')
    setVerseDone(true) // the verse is complete: it turns green, then moves on by itself
  }

  const answer = (option: string) => {
    if (verseDone || finished || wi === undefined) return
    if (normalize(option) === normalize(words[wi])) {
      const clean = wrong.length === 0
      if (clean) setFirstTry(firstTry + 1)
      filledGap(clean ? 'ok' : 'late')
    } else {
      playSound('wrong')
      setWrong((w) => (w.includes(normalize(option)) ? w : [...w, normalize(option)]))
    }
  }

  /** Fill this gap with its word. Costs the point for this gap. */
  const hint = () => {
    if (verseDone || finished || wi === undefined) return
    setHints(hints + 1)
    filledGap('hint')
  }

  /** Fill the rest of the verse: no points for it. */
  const show = () => {
    if (verseDone || finished) return
    setFilled((f) => { const next = { ...f }; for (const k of gaps.slice(g)) next[k] = 'hint'; return next })
    setShown(true)
    setVerseDone(true)
  }

  // A verse finished by choosing every word turns green and moves on by itself (not after Show).
  const nextRef = useRef(nextVerse)
  nextRef.current = nextVerse
  useEffect(() => {
    if (!verseDone || shown || finished) return
    const timer = window.setTimeout(() => nextRef.current(), 800)
    return () => window.clearTimeout(timer)
  }, [verseDone, shown, finished, vi])

  const pct = summary ? Math.round(summary.score * 100) : 0
  const passed = summary ? summary.score >= PASS : false
  const progressPct = Math.round(((finished ? verses.length : vi) / verses.length) * 100)
  const weakIds = new Set(done.filter((d) => d.weak).map((d) => d.segId))

  const emojiFor = (i: number) => seg.emojis?.[i]
  const chipLook = (how: How) =>
    how === 'hint' ? '!border-gold !bg-gold/20 !shadow-[0_3px_0_var(--color-gold)]' : '!border-green !bg-green-soft !shadow-[0_3px_0_var(--color-green)]'

  return (
    <>
      {outcome && summary && <EndSound passed={summary.score >= PASS} levelUp={outcome.change === 'up'} />}
      <div className="h-3 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-green transition-all" style={{ width: `${progressPct}%` }} />
      </div>
      {!finished && <Tip id="choose">{t('For each gap, tap the right word out of a few. Hint fills the gap and costs a point; Show fills the verse.')}</Tip>}

      <div className="flex flex-col gap-3">
        {verses.map(({ seg: s }, i) => {
          if (!finished && i > vi) return null
          if (finished || i < vi) {
            return (
              <div key={s.id} className={`card bg-snow p-3 leading-8 text-muted ${weakIds.has(s.id) ? '!border-gold' : ''}`}>
                <sup className="mr-2 font-black text-blue">{s.chapter}:{s.verse}</sup>{s.text}
                {weakIds.has(s.id) && <span className="ml-2 text-sm" title={t('You needed help here: it will come back sooner')}>💡</span>}
              </div>
            )
          }
          return (
            <div key={s.id} className="flex flex-col gap-2">
              <div className="text-sm font-black text-blue">{s.chapter}:{s.verse}</div>
              <div className="card flex flex-wrap items-center gap-x-2 gap-y-2 p-3 text-lg font-bold">
                {words.map((w, k) => {
                  const emoji = emojiFor(k)
                  if (!gaps.includes(k)) {
                    const e = emoji && emojiForVisibleWord(emojiMode) ? emoji : undefined
                    return <span key={k} className="px-1 py-2">{e ? <ruby>{w}<rp>(</rp><rt className="text-[0.7em] leading-none">{e}</rt><rp>)</rp></ruby> : w}</span>
                  }
                  const how = filled[k]
                  if (how) return <span key={k} className={`card px-3 py-2 text-lg font-bold ${chipLook(how)}`}>{w}</span>
                  const current = k === wi && !verseDone
                  return (
                    <span
                      key={k} ref={current ? gapRef : undefined} aria-label={t('Gap')}
                      className={`inline-flex h-11 min-w-16 items-center justify-center rounded-xl border-2 border-dashed text-2xl ${current ? 'border-blue bg-blue-soft' : 'border-line bg-snow'}`}
                    >
                      {emoji && emojiForHiddenWord(emojiMode, level >= 4, helped) ? emoji : null}
                    </span>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      <div className={`fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 ${
        finished ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bar-bad') : verseDone ? 'border-green-soft bg-green-soft' : 'border-line bg-surface'}`}>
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
                  {outcome.change === 'up' ? (coached ? ` · ${t('harder next time')}` : ` · ${t('next: {level}', { level: chooseLevelLabel(outcome.level, t) })}`) : ''}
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
          ) : verseDone ? (
            <>
              <div className="text-xl font-black text-green-dark">{shown ? t('Here it is') : hints ? t('Done (with help)') : t('Correct!')}</div>
              {shown && <button className="btn" onClick={() => nextVerse()}>{vi + 1 < verses.length ? t('Continue') : t('Finish')}</button>}
            </>
          ) : (
            <>
              <p className="w-full text-center text-sm font-extrabold text-muted">{t('Which word fits the gap?')}</p>
              <div className="flex w-full flex-wrap justify-center gap-2">
                {options.map((o) => {
                  const bad = wrong.includes(normalize(o))
                  return (
                    <button
                      key={`${vi}:${g}:${o}`} disabled={bad} onClick={() => answer(o)}
                      className={`card px-4 py-2.5 text-lg font-bold active:translate-y-0.5 ${bad ? '!border-red !bg-red/10 !text-red opacity-70 line-through' : ''}`}
                    >
                      {o}
                    </button>
                  )
                })}
              </div>
              <div className="flex w-full items-center justify-between gap-3">
                <button className="btn btn-ghost !px-3 !py-2 !text-xs" onClick={show}>👁 {t('Show')}</button>
                <button className="btn btn-blue" onClick={hint}>💡 {t('Hint')}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
