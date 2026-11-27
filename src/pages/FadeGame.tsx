import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db, newId, type Chunk, type Memory } from '../lib/db'
import {
  LEVELS, MAX_LEVEL, emptyResult, gapCount, isScorable, judgeLetters, judgeWord, levelLabel, maskWord, nextLevel, pickGaps, wordScore,
  type Judgement, type Variant, type WordResult,
} from '../lib/fade'
import { wordsPerMinute } from '../lib/typing'
import { recordPlay, useCoachParams, useContinue } from '../lib/learning'
import type { SegmentScore } from '../lib/segments'
import { useSettings } from '../store'

const PASS = 0.85

interface Summary { score: number; revealed: number; close: number; perfect: number; total: number; segments: SegmentScore[] }
interface Outcome { level: number; change: 'up' | 'down' | 'same' }

export default function FadeGame() {
  const { id = '', chunkId = '', variant: variantParam = 'type' } = useParams()
  const variant: Variant = variantParam === 'letters' ? 'letters' : 'type'
  // Keyed so switching chunk or variant starts fresh (own saved level, own run).
  return <FadePage key={`${id}:${chunkId}:${variant}`} id={id} chunkId={chunkId} variant={variant} />
}

function FadePage({ id, chunkId, variant }: { id: string; chunkId: string; variant: Variant }) {
  const navigate = useNavigate()
  const setFadeVariant = useSettings((s) => s.setFadeVariant)

  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const progress = useLiveQuery(() => db.progress.get(`${chunkId}:${variant}`).then((p) => p ?? null), [chunkId, variant])

  const { coached, stage, forcedLevel } = useCoachParams()
  const [level, setLevel] = useState<number | null>(null)
  const [runKey, setRunKey] = useState(0)

  useEffect(() => { setFadeVariant(variant) }, [variant, setFadeVariant])
  // Start at the saved level once it has loaded.
  useEffect(() => { if (progress !== undefined && level === null) setLevel(forcedLevel ?? progress?.level ?? 0) }, [progress, level, forcedLevel])

  if (memory === undefined || progress === undefined || level === null) return <p className="text-muted">Loading…</p>
  const chunk = memory?.chunks.find((c) => c.id === chunkId)
  if (!memory || !chunk) return (
    <div className="flex flex-col gap-3"><Link to="/" className="text-blue">← Home</Link><p className="text-red">Chunk not found.</p></div>
  )

  const restart = (l: number) => { setLevel(Math.min(Math.max(l, 0), MAX_LEVEL)); setRunKey((k) => k + 1) }
  const totalWords = chunk.segments.reduce((n, sg) => n + sg.text.split(/\s+/).filter(isScorable).length, 0)

  const onFinish = async (summary: Summary, durationMs: number, typedChars: number): Promise<Outcome> => {
    const now = Date.now()
    void db.attempts.add({
      id: newId(), memoryId: memory.id, chunkId: chunk.id, game: variant === 'type' ? 'fade-type' : 'fade-letters',
      accuracy: summary.score, wpm: variant === 'type' ? wordsPerMinute(typedChars, durationMs) : 0,
      durationMs, hinted: summary.revealed > 0, at: now,
    })
    const played = await recordPlay(
      { memoryId: memory.id, chunkId: chunk.id, game: variant === 'type' ? 'fade-type' : 'fade-letters', level, segments: summary.segments, score: summary.score },
      coached ? { stage } : null,
    )
    if (coached) return { level, change: played?.change ?? 'same' }
    const out = nextLevel(level, summary.score)
    void db.progress.put({
      id: `${chunk.id}:${variant}`, memoryId: memory.id, chunkId: chunk.id, variant,
      level: out.level, runs: (progress?.runs ?? 0) + 1, updatedAt: now,
    })
    return out
  }

  return (
    <div className="flex flex-col gap-4 pb-44">
      <div className="flex items-center gap-3">
        <Link to={`/memory/${memory.id}`} className="text-2xl text-muted" aria-label="Close">✕</Link>
        {coached ? <div className="flex-1" /> : (
        <div className="flex flex-1 rounded-xl border-2 border-line p-0.5 text-center text-sm">
          {(['type', 'letters'] as const).map((v) => (
            <button
              key={v}
              onClick={() => navigate(`/memory/${memory.id}/fade/${chunk.id}/${v}`, { replace: true })}
              className={`flex-1 rounded-lg px-2 py-1 ${v === variant ? 'bg-blue text-white' : 'text-muted'}`}
            >
              {v === 'type' ? 'Words' : 'First letters'}
            </button>
          ))}
        </div>
        )}
      </div>

      <div>
        <p className="text-sm uppercase tracking-widest text-muted">Practice{coached ? ' · picked for you' : ''}</p>
        <h1 className="text-2xl font-black">{chunk.title}</h1>
        {coached ? (
          <p className="mt-1 text-sm text-muted">{variant === 'type' ? 'Words' : 'First letters'} · {levelLabel(level, totalWords)}</p>
        ) : (
        <div className="mt-2 flex items-center gap-2 text-sm">
          <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level <= 0} onClick={() => restart(level - 1)} aria-label="Easier">◂</button>
          <span className="font-extrabold text-green-dark">🌱 Level {level + 1}/{LEVELS.length}</span>
          <span className="text-muted">· {levelLabel(level, totalWords)}</span>
          <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level >= MAX_LEVEL} onClick={() => restart(level + 1)} aria-label="Harder">▸</button>
        </div>
        )}
      </div>

      <Run
        key={`${variant}:${level}:${runKey}`}
        memory={memory}
        chunk={chunk}
        variant={variant}
        level={level}
        coached={coached}
        onFinish={onFinish}
        onAgain={restart}
      />
    </div>
  )
}

function Run({ memory, chunk, variant, level, coached, onFinish, onAgain }: {
  memory: Memory
  chunk: Chunk
  variant: Variant
  level: number
  coached: boolean
  onFinish: (s: Summary, durationMs: number, typedChars: number) => Promise<Outcome>
  onAgain: (level: number) => void
}) {
  const memoryId = memory.id
  const goNext = useContinue(memoryId)
  const verses = chunk.segments.map((seg) => ({ seg, words: seg.text.split(/\s+/).filter(Boolean) }))

  const key = (v: number, w: number) => `${v}:${w}`

  // Only the gaps are played; every other word is shown complete. Higher levels have more gaps.
  const scorableTotal = verses.reduce((n, vs) => n + vs.words.filter(isScorable).length, 0)
  const gaps = pickGaps(verses.map((v) => v.words), gapCount(level, scorableTotal), chunk.id)
  const total = gaps.size

  const firstFrom = (v: number, w: number): [number, number] | null => {
    for (let vi = v; vi < verses.length; vi++)
      for (let wi = vi === v ? w : 0; wi < verses[vi].words.length; wi++)
        if (gaps.has(key(vi, wi))) return [vi, wi]
    return null
  }
  const nextAfter = (v: number, w: number) => firstFrom(v, w + 1)

  const [pos, setPos] = useState<[number, number] | null>(() => firstFrom(0, 0))
  const [results, setResults] = useState<Record<string, WordResult>>({})
  const [value, setValue] = useState('')
  const [shake, setShake] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)
  const activeRef = useRef<HTMLElement | null>(null)
  const startedAt = useRef<number | null>(null)
  const typedChars = useRef(0)
  const shakeTimer = useRef<number | undefined>(undefined)

  const finished = pos === null
  // Gaps already settled = gaps before the current position.
  const doneCount = (() => {
    if (!pos) return total
    let n = 0
    for (let vi = 0; vi <= pos[0]; vi++)
      for (let wi = 0; wi < verses[vi].words.length; wi++) {
        if (vi === pos[0] && wi >= pos[1]) break
        if (gaps.has(key(vi, wi))) n++
      }
    return n
  })()

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [pos])
  useEffect(() => { if (!finished) inputRef.current?.focus() }, [finished])
  useEffect(() => () => window.clearTimeout(shakeTimer.current), [])

  const current = pos ? verses[pos[0]].words[pos[1]] : ''

  /** Record the current word with `patch`, then move on (or finish the run). */
  const settle = (patch: Partial<WordResult>) => {
    if (!pos) return
    const k = key(...pos)
    const res = { ...(results[k] ?? emptyResult()), ...patch }
    const all = { ...results, [k]: res }
    setResults(all)
    setValue('')
    const next = nextAfter(...pos)
    setPos(next)
    if (!next) {
      const list = Object.values(all)
      const sum: Summary = {
        total,
        score: total ? list.reduce((n, r) => n + wordScore(r), 0) / total : 0,
        revealed: list.filter((r) => r.revealed).length,
        close: list.filter((r) => !r.revealed && (r.close || r.mistakes > 0)).length,
        perfect: list.filter((r) => wordScore(r) === 1).length,
        // Verses without gaps were only read, not recalled, so they are not scored.
        segments: verses.flatMap(({ seg, words }, vi) => {
          const idx = words.map((_, wi) => wi).filter((wi) => gaps.has(key(vi, wi)))
          if (!idx.length) return []
          const sumScores = idx.reduce((n, wi) => n + wordScore(all[key(vi, wi)] ?? emptyResult()), 0)
          return [{ segId: seg.id, score: sumScores / idx.length }]
        }),
      }
      setSummary(sum)
      void onFinish(sum, startedAt.current ? Date.now() - startedAt.current : 0, typedChars.current).then(setOutcome)
    }
  }

  const fail = () => {
    if (!pos) return
    const k = key(...pos)
    setResults((r) => ({ ...r, [k]: { ...(r[k] ?? emptyResult()), mistakes: (r[k]?.mistakes ?? 0) + 1 } }))
    setValue('')
    setShake(true)
    window.clearTimeout(shakeTimer.current)
    shakeTimer.current = window.setTimeout(() => setShake(false), 320)
  }

  const apply = (j: Judgement, raw: string, submitted: boolean) => {
    if (j === 'match') { typedChars.current += current.length + 1; settle({}) }
    else if (j === 'close') { typedChars.current += current.length + 1; settle({ close: true }) }
    else if (j === 'wrong') fail()
    else setValue(variant === 'letters' ? raw.replace(/\s/g, '') : submitted ? raw.trimEnd() : raw)
  }

  const onChange = (raw: string) => {
    if (!pos) return
    if (startedAt.current === null && raw) startedAt.current = Date.now()
    if (variant === 'letters') apply(judgeLetters(current, raw), raw, false)
    else {
      const submitted = /\s$/.test(raw)
      apply(judgeWord(current, raw, submitted), raw, submitted)
    }
  }

  const reveal = () => {
    if (!pos) return
    if (startedAt.current === null) startedAt.current = Date.now()
    settle({ revealed: true })
    inputRef.current?.focus()
  }

  const progressPct = total ? Math.round((Math.min(doneCount, total) / total) * 100) : 0
  const pct = summary ? Math.round(summary.score * 100) : 0
  const passed = summary ? summary.score >= PASS : false
  const hideAll = LEVELS[Math.min(level, MAX_LEVEL)] >= 1

  return (
    <>
      <div className="h-3 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-green transition-all" style={{ width: `${finished ? 100 : progressPct}%` }} />
      </div>
      {!finished && (
        <p className="text-sm text-muted">
          Fill in the gaps: {variant === 'type' ? 'type each missing word.' : 'type just the first letter of each missing word.'} Stuck? Tap the highlighted block to see it.
        </p>
      )}

      <div className="flex flex-col gap-3">
        {verses.map(({ seg, words }, vi) => {
          if (pos && vi > pos[0]) return null // later verses stay hidden until you reach them
          return (
            <div key={seg.id} className="card p-3 leading-[2.6rem]">
              <sup className="mr-2 font-black text-blue">{seg.chapter}:{seg.verse}</sup>
              {words.map((w, wi) => {
                const k = key(vi, wi)
                const res = results[k]
                const isCurrent = !!pos && pos[0] === vi && pos[1] === wi
                const doneWord = !!res && !isCurrent && (finished || vi < (pos?.[0] ?? 0) || wi < (pos?.[1] ?? 0))
                if (!isScorable(w) || !gaps.has(k) || doneWord) {
                  return (
                    <span key={wi} className={`mr-1.5 inline-block rounded-lg px-1 ${res?.revealed ? 'bg-gold/30' : ''}`}>{w}</span>
                  )
                }
                const label = hideAll ? ' ' : maskWord(w, level, `${chunk.id}:${vi}:${wi}`)
                return (
                  <button
                    key={wi}
                    ref={isCurrent ? (el) => { activeRef.current = el } : undefined}
                    onClick={isCurrent ? reveal : undefined}
                    disabled={!isCurrent}
                    aria-label={isCurrent ? 'Show this word' : 'Hidden word'}
                    style={{ minWidth: hideAll ? '2.2rem' : `${Math.max(w.length, 2)}ch` }}
                    className={`mr-1.5 inline-block rounded-lg border-2 px-1.5 text-center tracking-wider ${
                      !isCurrent
                        ? 'border-line bg-snow text-muted'
                        : shake
                          ? 'shake border-red bg-red/10 text-red'
                          : 'border-blue bg-blue-soft text-blue shadow-[0_2px_0_var(--color-blue)]'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>

      {finished && <p className="text-sm text-muted"><span className="rounded bg-gold/30 px-1">gold</span> = words you had to be shown</p>}

      <div className={`fixed inset-x-0 bottom-0 z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${
        finished ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bg-red/10') : 'border-line bg-white'}`}>
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          {!finished ? (
            <>
              <input
                ref={inputRef}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && variant === 'type') apply(judgeWord(current, value, true), value, true) }}
                autoFocus
                autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
                enterKeyHint="go"
                placeholder={variant === 'type' ? 'Type the word…' : 'Type the first letter…'}
                aria-label="Your answer"
                className={`card min-w-0 flex-1 p-3 text-lg font-bold focus:outline-none ${shake ? 'shake !border-red' : 'focus:border-blue'}`}
              />
              <button className="btn btn-ghost shrink-0" onClick={reveal}>👁 Show</button>
            </>
          ) : summary && outcome ? (
            <>
              <div className={`min-w-0 ${passed ? 'text-green-dark' : 'text-red'}`}>
                <div className="text-xl font-black">
                  {outcome.change === 'up' ? '🌱 Level up!' : passed ? 'Great job!' : 'Keep going!'} {pct}%
                </div>
                <div className="text-sm">
                  {summary.perfect}/{summary.total} first try
                  {summary.revealed ? ` · ${summary.revealed} shown` : ''}
                  {outcome.change === 'down' ? ' · easier next time' : ''}
                  {outcome.change === 'up' ? (coached ? ' · harder next time' : ` · next: ${levelLabel(outcome.level, scorableTotal)}`) : ''}
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                {coached ? (
                  <>
                    <Link to={`/memory/${memoryId}`} className="btn btn-ghost">Path</Link>
                    <button className="btn" onClick={() => void goNext()}>Continue</button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-ghost" onClick={() => onAgain(outcome.level)}>Again</button>
                    <Link to={`/memory/${memoryId}`} className="btn">Done</Link>
                  </>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </>
  )
}
