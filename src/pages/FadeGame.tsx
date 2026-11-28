import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db, newId, type Chunk, type Memory } from '../lib/db'
import { EndSound, playSound } from '../lib/sound'
import { chunkOf } from '../lib/scope'
import PaceNote from '../components/PaceNote'
import { RetryBanner, RetryButton } from '../components/Retry'
import { restrictChunk, weakIds } from '../lib/retry'
import GameBadge from '../components/GameBadge'
import Tip from '../components/Tip'
import { useT } from '../lib/i18n'
import {
  LEVELS, MAX_LEVEL, emptyResult, isScorable, judgeLetters, judgeWord, levelLabel, maskWord, nextLevel, wordScore,
  type Judgement, type Variant, type WordResult,
} from '../lib/fade'
import { wordsPerMinute } from '../lib/typing'
import { recordPlay, useCoachParams, useContinue } from '../lib/learning'
import { markedIndices, useMarks } from '../lib/marks'
import { answerInputProps } from '../lib/inputProps'
import { emojiForHiddenWord, emojiForVisibleWord } from '../lib/emojiCue'
import { keepVisible } from '../lib/viewport'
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
  const t = useT()
  const navigate = useNavigate()
  const setFadeVariant = useSettings((s) => s.setFadeVariant)

  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const progress = useLiveQuery(() => db.progress.get(`${chunkId}:${variant}`).then((p) => p ?? null), [chunkId, variant])

  const { coached: coachedParam, retry, only, stage, forcedLevel } = useCoachParams()
  const coached = coachedParam || retry
  const [level, setLevel] = useState<number | null>(null)
  const [runKey, setRunKey] = useState(0)

  useEffect(() => { setFadeVariant(variant) }, [variant, setFadeVariant])
  // Start at the saved level once it has loaded.
  useEffect(() => { if (progress !== undefined && level === null) setLevel(forcedLevel ?? progress?.level ?? 0) }, [progress, level, forcedLevel])

  if (memory === undefined || progress === undefined || level === null) return <p className="text-muted">{t('Loading…')}</p>
  const rawChunk = chunkOf(memory, chunkId)
  const chunk = rawChunk && restrictChunk(rawChunk, only)
  if (!memory || !chunk) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Chunk not found.')}</p></div>
  )

  const restart = (l: number) => { setLevel(Math.min(Math.max(l, 0), MAX_LEVEL)); setRunKey((k) => k + 1) }

  const onFinish = async (summary: Summary, durationMs: number, typedChars: number): Promise<Outcome> => {
    if (retry) return { level, change: 'same' } // a retry is only practice
    const now = Date.now()
    void db.attempts.add({
      id: newId(), memoryId: memory.id, chunkId: chunk.id, game: variant === 'type' ? 'fade-type' : 'fade-letters',
      accuracy: summary.score, wpm: variant === 'type' ? wordsPerMinute(typedChars, durationMs) : 0,
      durationMs, hinted: summary.revealed > 0, words: summary.total, at: now,
    })
    const played = await recordPlay(
      { memoryId: memory.id, chunkId: chunk.id, game: variant === 'type' ? 'fade-type' : 'fade-letters', level, segments: summary.segments, score: summary.score, durationMs, units: summary.total },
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
        <Link to={`/memory/${memory.id}`} className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
        {coached ? <GameBadge emoji={variant === 'type' ? '⌨️' : '✍️'} name={variant === 'type' ? t('Type the words') : t('Type the first letters')} /> : (
        <div className="flex flex-1 rounded-xl border-2 border-line p-0.5 text-center text-sm">
          {(['type', 'letters'] as const).map((v) => (
            <button
              key={v}
              onClick={() => navigate(`/memory/${memory.id}/fade/${chunk.id}/${v}`, { replace: true })}
              className={`flex-1 rounded-lg px-2 py-1 ${v === variant ? 'bg-blue text-white' : 'text-muted'}`}
            >
              {v === 'type' ? t('Words') : t('First letters')}
            </button>
          ))}
        </div>
        )}
      </div>

      <div>
        <p className="text-sm uppercase tracking-widest text-muted">{t('Practice')}{coached ? ` · ${t('picked for you')}` : ''}</p>
        <h1 className="text-2xl font-black">{chunk.title}</h1>
        <RetryBanner />
        {coached ? (
          <p className="mt-1 text-sm text-muted">{variant === 'type' ? t('Words') : t('First letters')} · {levelLabel(level, t)}</p>
        ) : (
        <div className="mt-2 flex items-center gap-2 text-sm">
          <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level <= 0} onClick={() => restart(level - 1)} aria-label={t('Easier')}>◂</button>
          <span className="font-extrabold text-green-dark">🌱 {t('Level')} {level + 1}/{LEVELS.length}</span>
          <span className="text-muted">· {levelLabel(level, t)}</span>
          <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level >= MAX_LEVEL} onClick={() => restart(level + 1)} aria-label={t('Harder')}>▸</button>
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
  const t = useT()
  const memoryId = memory.id
  const goNext = useContinue(memoryId)
  const verses = chunk.segments.map((seg) => ({ seg, words: seg.text.split(/\s+/).filter(Boolean) }))
  const marks = useMarks(memory.id)
  const emojiMode = useSettings((s) => s.emojiMode)
  // Position of each word among the scorable ones, to match the words the user marked as missed.
  const scorableAt = verses.map(({ words }) => { let n = 0; return words.map((w) => (isScorable(w) ? n++ : -1)) })

  const firstFrom = (v: number, w: number): [number, number] | null => {
    for (let vi = v; vi < verses.length; vi++)
      for (let wi = vi === v ? w : 0; wi < verses[vi].words.length; wi++)
        if (isScorable(verses[vi].words[wi])) return [vi, wi]
    return null
  }
  const nextAfter = (v: number, w: number) => firstFrom(v, w + 1)
  const total = verses.reduce((n, vs) => n + vs.words.filter(isScorable).length, 0)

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
  // Words already settled = scorable words before the current position.
  const doneCount = (() => {
    if (!pos) return total
    let n = 0
    for (let vi = 0; vi <= pos[0]; vi++)
      for (let wi = 0; wi < verses[vi].words.length; wi++) {
        if (vi === pos[0] && wi >= pos[1]) break
        if (isScorable(verses[vi].words[wi])) n++
      }
    return n
  })()

  useEffect(() => {
    keepVisible(activeRef.current)
  }, [pos])
  useEffect(() => { if (!finished) inputRef.current?.focus({ preventScroll: true }) }, [finished])
  useEffect(() => () => window.clearTimeout(shakeTimer.current), [])

  const key = (v: number, w: number) => `${v}:${w}`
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
        segments: verses.map(({ seg, words }, vi) => {
          const scorableIdx = words.map((w, wi) => (isScorable(w) ? wi : -1)).filter((wi) => wi >= 0)
          const sumScores = scorableIdx.reduce((n, wi) => n + wordScore(all[key(vi, wi)] ?? emptyResult()), 0)
          return { segId: seg.id, score: scorableIdx.length ? sumScores / scorableIdx.length : 1 }
        }),
      }
      setSummary(sum)
      void onFinish(sum, startedAt.current ? Date.now() - startedAt.current : 0, typedChars.current).then(setOutcome)
    }
  }

  const fail = () => {
    if (!pos) return
    playSound('wrong')
    const k = key(...pos)
    setResults((r) => ({ ...r, [k]: { ...(r[k] ?? emptyResult()), mistakes: (r[k]?.mistakes ?? 0) + 1 } }))
    setValue('')
    setShake(true)
    window.clearTimeout(shakeTimer.current)
    shakeTimer.current = window.setTimeout(() => setShake(false), 320)
  }

  const apply = (j: Judgement, raw: string, submitted: boolean) => {
    if (j === 'match') { typedChars.current += current.length + 1; playSound('tick'); settle({}) }
    else if (j === 'close') { typedChars.current += current.length + 1; playSound('tick'); settle({ close: true }) }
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
    inputRef.current?.focus({ preventScroll: true })
  }

  const progressPct = total ? Math.round((Math.min(doneCount, total) / total) * 100) : 0
  const pct = summary ? Math.round(summary.score * 100) : 0
  const passed = summary ? summary.score >= PASS : false
  const hideAll = level >= MAX_LEVEL

  return (
    <>
      {outcome && summary && <EndSound passed={summary.score >= PASS} levelUp={outcome.change === 'up'} />}
      <div className="h-3 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-green transition-all" style={{ width: `${finished ? 100 : progressPct}%` }} />
      </div>
      {!finished && (
        <Tip id={`fade-${variant}`}>
          {variant === 'type' ? t('Type each word.') : t('Type just the first letter of each word.')} {t('Stuck? Tap the highlighted block to see it.')}
        </Tip>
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
                const emoji = scorableAt[vi][wi] >= 0 ? seg.emojis?.[scorableAt[vi][wi]] : undefined
                if (!isScorable(w) || doneWord) {
                  const shownEmoji = emoji && emojiForVisibleWord(emojiMode) ? emoji : undefined
                  return (
                    <span key={wi} className={`mr-1.5 inline-block rounded-lg px-1 ${res?.revealed ? 'bg-gold/30' : ''}`}>
                      {shownEmoji ? <ruby>{w}<rp>(</rp><rt className="text-[0.7em] leading-none">{shownEmoji}</rt><rp>)</rp></ruby> : w}
                    </span>
                  )
                }
                const missed = markedIndices(marks?.get(seg.id)).includes(scorableAt[vi][wi])
                const label = hideAll ? ' ' : maskWord(w, missed ? Math.min(level + 2, MAX_LEVEL) : level, `${chunk.id}:${vi}:${wi}`)
                const cue = emoji && emojiForHiddenWord(emojiMode, level >= 4, false) ? emoji : undefined
                return (
                  <span key={wi} className="relative mr-1.5 inline-block">
                  {cue && <span className="pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 text-base leading-none" aria-hidden>{cue}</span>}
                  <button
                    ref={isCurrent ? (el) => { activeRef.current = el } : undefined}
                    onClick={isCurrent ? reveal : undefined}
                    disabled={!isCurrent}
                    aria-label={isCurrent ? t('Show this word') : t('Hidden word')}
                    style={{ minWidth: hideAll ? '2.2rem' : `${Math.max(w.length, 2)}ch` }}
                    className={`inline-block rounded-lg border-2 px-1.5 text-center tracking-wider ${
                      !isCurrent
                        ? 'border-line bg-snow text-muted'
                        : shake
                          ? 'shake border-red bg-red/10 text-red'
                          : 'border-blue bg-blue-soft text-blue shadow-[0_2px_0_var(--color-blue)]'
                    }`}
                  >
                    {label}
                  </button>
                  </span>
                )
              })}
            </div>
          )
        })}
      </div>

      {finished && <p className="text-sm text-muted"><span className="rounded bg-gold/30 px-1">{t('gold')}</span> {t('= words you had to be shown')}</p>}

      <div className={`fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${
        finished ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bar-bad') : 'border-line bg-surface'}`}>
        <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-3">
          {!finished ? (
            <>
              <input
                ref={inputRef}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && variant === 'type') apply(judgeWord(current, value, true), value, true) }}
                autoFocus
                {...answerInputProps}
                enterKeyHint="go"
                placeholder={variant === 'type' ? t('Type the word…') : t('Type the first letter…')}
                aria-label={t('Your answer')}
                className={`card min-w-0 flex-1 p-3 text-lg font-bold focus:outline-none ${shake ? 'shake !border-red' : 'focus:border-blue'}`}
              />
              <button className="btn btn-ghost shrink-0" onClick={reveal}>👁 {t('Show')}</button>
            </>
          ) : summary && outcome ? (
            <>
              <div className={`min-w-0 ${passed ? 'text-green-dark' : 'text-red'}`}>
                <div className="text-xl font-black">
                  {outcome.change === 'up' ? `🌱 ${t('Level up!')}` : passed ? t('Great job!') : t('Keep going!')} {pct}%
                </div>
                <div className="text-sm">
                  {t('{a}/{b} first try', { a: summary.perfect, b: summary.total })}
                  {summary.revealed ? ` · ${t('{n} shown', { n: summary.revealed })}` : ''}
                  {outcome.change === 'down' ? ` · ${t('easier next time')}` : ''}
                  {outcome.change === 'up' ? (coached ? ` · ${t('harder next time')}` : ` · ${t('next: {level}', { level: levelLabel(outcome.level, t) })}`) : ''}
                </div>
                <PaceNote />
                <RetryButton ids={weakIds(summary.segments)} level={level} />
              </div>
              <div className="flex w-full gap-2 [&>*]:flex-1 sm:w-auto sm:[&>*]:flex-none">
                {coached ? (
                  <>
                    <Link to={`/memory/${memoryId}`} className="btn btn-ghost">{t('Path')}</Link>
                    <button className="btn" onClick={() => void goNext()}>{t('Continue')}</button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-ghost" onClick={() => onAgain(outcome.level)}>{t('Again')}</button>
                    <Link to={`/memory/${memoryId}`} className="btn">{t('Done')}</Link>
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
