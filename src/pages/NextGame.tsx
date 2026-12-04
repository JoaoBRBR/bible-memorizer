import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import GameBadge from '../components/GameBadge'
import PaceNote from '../components/PaceNote'
import { RetryBanner, RetryButton } from '../components/Retry'
import Tip from '../components/Tip'
import VerseWords from '../components/VerseWords'
import { db, type Chunk, type Memory } from '../lib/db'
import { emojiForVisibleWord, withEmojis } from '../lib/emojiCue'
import { nextLevel } from '../lib/fade'
import { useT } from '../lib/i18n'
import { answerInputProps } from '../lib/inputProps'
import { finishRun, useCoachParams, useContinue } from '../lib/learning'
import { Link } from '../lib/nav'
import { exitTarget } from '../lib/navPlan'
import {
  NEXT_MAX, PICK_WORDS, expectedOpening, gradeNext, nextLevelLabel, nextOptions, nextScore, opening, tail, transitionsFor,
} from '../lib/nextVerse'
import { restrictChunk } from '../lib/retry'
import { chunkOf } from '../lib/scope'
import { EndSound, playSound } from '../lib/sound'
import { showPath } from '../lib/viewState'
import { useSettings } from '../store'

const PASS = 0.85
const FORGOT = 0.2 // said it yourself and could not

interface Done { segId: string; score: number; weak: boolean }
interface Summary { score: number; verses: number; weak: string[]; segments: { segId: string; score: number }[]; units: number; helped: number }
interface Outcome { level: number; change: 'up' | 'down' | 'same' }

export default function NextGame() {
  const { id = '', chunkId = '' } = useParams()
  return <NextPage key={`${id}:${chunkId}`} id={id} chunkId={chunkId} />
}

function NextPage({ id, chunkId }: { id: string; chunkId: string }) {
  const t = useT()
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const progress = useLiveQuery(() => db.progress.get(`${chunkId}:next`).then((p) => p ?? null), [chunkId])
  const { coached: coachedParam, retry, only, stage, forcedLevel } = useCoachParams()
  const coached = coachedParam || retry
  const [level, setLevel] = useState<number | null>(null)
  const [runKey, setRunKey] = useState(0)

  useEffect(() => {
    if (progress !== undefined && level === null) setLevel(Math.min(forcedLevel ?? progress?.level ?? 0, NEXT_MAX))
  }, [progress, level, forcedLevel])

  if (memory === undefined || progress === undefined || level === null) return <p className="text-muted">{t('Loading…')}</p>
  const rawChunk = chunkOf(memory, chunkId)
  const chunk = rawChunk && restrictChunk(rawChunk, only)
  if (!memory || !chunk) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Chunk not found.')}</p></div>
  )

  const restart = (l: number) => { setLevel(Math.min(Math.max(l, 0), NEXT_MAX)); setRunKey((k) => k + 1) }

  const onFinish = async (summary: Summary, durationMs: number): Promise<Outcome> => {
    if (retry) return { level, change: 'same' } // a retry is only practice
    const now = Date.now()
    const played = await finishRun({
      memoryId: memory.id, chunkId: chunk.id, game: 'next', level, segments: summary.segments, score: summary.score,
      durationMs, hinted: summary.helped > 0, weak: summary.weak, units: summary.units, coached: coachedParam ? { stage } : null,
    })
    if (coached) return { level, change: played?.change ?? 'same' }
    const out = nextLevel(level, summary.score, NEXT_MAX)
    void db.progress.put({
      id: `${chunk.id}:next`, memoryId: memory.id, chunkId: chunk.id, variant: 'next',
      level: out.level, runs: (progress?.runs ?? 0) + 1, updatedAt: now,
    })
    return out
  }

  return (
    <div className="flex flex-col gap-4 pb-56">
      <div className="flex items-center gap-3">
        <Link to={exitTarget(memory.id)} className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
        {!coached && <p className="text-sm uppercase tracking-widest text-muted">{t('What comes next?')}</p>}
        <GameBadge emoji="➡️" name={t('What comes next?')} />
      </div>
      <div>
        <h1 className="text-2xl font-black">{chunk.title}</h1>
        <RetryBanner />
        {coached ? (
          <p className="mt-1 text-sm text-muted">{retry ? '' : `${t('Picked for you')} · `}{nextLevelLabel(level, t)}</p>
        ) : (
          <div className="mt-2 flex items-center gap-2 text-sm">
            <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level <= 0} onClick={() => restart(level - 1)} aria-label={t('Easier')}>◂</button>
            <span className="font-extrabold text-green-dark">🌱 {t('Level')} {level + 1}/{NEXT_MAX + 1}</span>
            <span className="min-w-0 truncate text-muted">· {nextLevelLabel(level, t)}</span>
            <button className="btn btn-ghost !px-2.5 !py-0.5" disabled={level >= NEXT_MAX} onClick={() => restart(level + 1)} aria-label={t('Harder')}>▸</button>
          </div>
        )}
      </div>
      <Run key={`${level}:${runKey}`} memory={memory} chunk={chunk} level={level} coached={coached} onFinish={onFinish} onAgain={restart} />
    </div>
  )
}

type Phase = 'asking' | 'right' | 'shown' | 'reveal' // right/shown: answered; reveal: level 3, verse is visible

function Run({ memory, chunk, level, coached, onFinish, onAgain }: {
  memory: Memory
  chunk: Chunk
  level: number
  coached: boolean
  onFinish: (s: Summary, durationMs: number) => Promise<Outcome>
  onAgain: (level: number) => void
}) {
  const t = useT()
  const emojiMode = useSettings((s) => s.emojiMode)
  const goNext = useContinue(memory.id)
  const all = useMemo(() => memory.chunks.flatMap((c) => c.segments), [memory])
  const transitions = useMemo(() => transitionsFor(chunk.segments, all), [chunk, all])
  const startedAt = useRef(Date.now())

  const [ti, setTi] = useState(0)
  const [phase, setPhase] = useState<Phase>('asking')
  const [mistakes, setMistakes] = useState(0)
  const [wrongIds, setWrongIds] = useState<string[]>([])
  const [typed, setTyped] = useState('')
  const [hinted, setHinted] = useState(false)
  const [kind, setKind] = useState<'late' | 'shown'>('shown') // how an answered verse counts: after mistakes or help, or shown to you
  const [shake, setShake] = useState(false)
  const [done, setDone] = useState<Done[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const finished = summary !== null
  const tr = transitions[ti]
  const expected = useMemo(() => (tr ? expectedOpening(tr.target.text) : []), [tr])
  const options = useMemo(() => (tr && level === 0 ? nextOptions(tr, all, 4) : []), [tr, level, all])

  useEffect(() => { if (!finished && phase === 'asking' && (level === 1 || level === 2)) inputRef.current?.focus({ preventScroll: true }) }, [ti, phase, level, finished])

  const record = (score: number) => {
    const all2 = [...done, { segId: tr.target.id, score, weak: score < 0.8 }]
    setDone(all2)
    if (ti + 1 < transitions.length) {
      setTi(ti + 1); setPhase('asking'); setMistakes(0); setWrongIds([]); setTyped(''); setHinted(false); setKind('shown')
      return
    }
    const sum: Summary = {
      score: all2.reduce((n, d) => n + d.score, 0) / all2.length, verses: all2.length,
      weak: all2.filter((d) => d.weak).map((d) => d.segId), segments: all2.map((d) => ({ segId: d.segId, score: d.score })),
      units: all2.length, helped: all2.filter((d) => d.score < 1).length,
    }
    setSummary(sum)
    void onFinish(sum, Date.now() - startedAt.current).then(setOutcome)
  }

  const correct = () => {
    playSound('correct')
    if (mistakes === 0 && !hinted) { setPhase('right'); return }
    setKind('late') // right in the end, but not at the first try
    setPhase('shown')
  }
  const wrong = () => { playSound('wrong'); setMistakes((m) => m + 1); setShake(true); window.setTimeout(() => setShake(false), 320) }
  const pick = (segId: string) => {
    if (phase !== 'asking') return
    if (segId === tr.target.id) correct()
    else { playSound('wrong'); setMistakes((m) => m + 1); setWrongIds((w) => [...w, segId]) }
  }
  const onTyped = (value: string) => {
    setTyped(value)
    if (gradeNext(level, expected, value)) correct() // right as soon as it is right: no need to press Check
  }
  const check = () => { if (!gradeNext(level, expected, typed)) wrong() }
  const show = () => { setKind('shown'); setPhase('shown') }

  // Answered at the first try: the verse is shown for a moment, then on to the next.
  const recordRef = useRef(record)
  recordRef.current = record
  useEffect(() => {
    if (phase !== 'right' || finished) return
    const timer = window.setTimeout(() => recordRef.current(nextScore('first')), 1100)
    return () => window.clearTimeout(timer)
  }, [phase, finished, ti])

  const pct = summary ? Math.round(summary.score * 100) : 0
  const passed = summary ? summary.score >= PASS : false
  const progressPct = Math.round(((finished ? transitions.length : ti) / Math.max(1, transitions.length)) * 100)
  const weakIds = new Set(done.filter((d) => d.weak).map((d) => d.segId))
  const ref = (s: { chapter: number; verse: number }) => `${memory.bookName} ${s.chapter}:${s.verse}`
  const answered = phase === 'right' || phase === 'shown' || phase === 'reveal'

  if (!transitions.length) return (
    <div className="flex flex-col gap-3">
      <p className="text-muted">{t('Nothing comes before the first verse of a memory, so there is nothing to ask here.')}</p>
      <Link to={exitTarget(memory.id)} className="btn self-start">{t('Done')}</Link>
    </div>
  )

  return (
    <>
      {outcome && summary && <EndSound passed={summary.score >= PASS} levelUp={outcome.change === 'up'} />}
      <div className="h-3 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-green transition-all" style={{ width: `${progressPct}%` }} /></div>
      {!finished && ti === 0 && phase === 'asking' && <Tip id="next">{t('You see the end of a verse. What does the next verse start with?')}</Tip>}

      {!finished ? (
        <>
          <div className="card flex flex-col gap-2 p-4">
            <p className="text-sm text-muted">{ref(tr.prev)}</p>
            <p className="text-xl font-bold leading-9">{tail(tr.prev.text)}</p>
            <p className="mt-1 text-sm font-black text-blue">➡️ {t('What comes next?')} <span className="font-normal text-muted">({t('Verse {a} of {b}', { a: ti + 1, b: transitions.length })})</span></p>
          </div>

          {level === 0 && !answered && (
            <div className="flex flex-col gap-2" role="group" aria-label={t('Which verse comes next?')}>
              {options.map((o) => {
                const bad = wrongIds.includes(o.id)
                return (
                  <button key={`${ti}:${o.id}`} disabled={bad} onClick={() => pick(o.id)}
                    className={`card p-3 text-left text-lg font-bold active:translate-y-0.5 ${bad ? '!border-red !bg-red/10 !text-red line-through opacity-70' : ''}`}>
                    {opening(o.text, PICK_WORDS)}
                  </button>
                )
              })}
            </div>
          )}

          {(level === 1 || level === 2) && !answered && hinted && (
            <p className="card bg-blue-soft p-3 text-lg font-bold text-blue">{t('It starts with')}: {expected[0]} …</p>
          )}

          {answered && (
            <div className={`card p-4 text-lg font-bold leading-9 ${phase === 'right' ? '!border-green !bg-green-soft' : phase === 'reveal' ? '' : '!border-gold !bg-gold/10'}`}>
              <sup className="mr-2 font-black text-blue">{ref(tr.target)}</sup>
              <VerseWords seg={withEmojis(tr.target, emojiForVisibleWord(emojiMode))} />
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-2">
          {chunk.segments.map((s) => (
            <div key={s.id} className={`card p-3 ${weakIds.has(s.id) ? '!border-gold' : ''}`}>
              <sup className="mr-2 font-black text-blue">{s.chapter}:{s.verse}</sup>{s.text}
              {weakIds.has(s.id) && <span className="ml-2 text-sm" title={t('You needed help here: it will come back sooner')}>💡</span>}
            </div>
          ))}
        </div>
      )}

      <div className={`fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 ${
        finished ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bar-bad') : phase === 'right' ? 'border-green-soft bg-green-soft' : 'border-line bg-surface'}`}>
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3">
          {finished && summary && outcome ? (
            <>
              <div className={`min-w-0 ${passed ? 'text-green-dark' : 'text-red'}`}>
                <div className="text-xl font-black">{outcome.change === 'up' ? `🌱 ${t('Level up!')}` : passed ? t('Great job!') : t('Keep going!')} {pct}%</div>
                <div className="text-sm">
                  {t(summary.verses === 1 ? '{n} verse' : '{n} verses', { n: summary.verses })}
                  {outcome.change === 'down' ? ` · ${t('easier next time')}` : ''}
                  {outcome.change === 'up' ? (coached ? ` · ${t('harder next time')}` : ` · ${t('next: {level}', { level: nextLevelLabel(outcome.level, t) })}`) : ''}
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
          ) : phase === 'right' ? (
            <div className="text-xl font-black text-green-dark">{t('Correct!')}</div>
          ) : phase === 'shown' ? (
            <>
              <div className="text-xl font-black text-gold">{t('Here it is')}</div>
              <button className="btn" onClick={() => record(nextScore(kind))}>{ti + 1 < transitions.length ? t('Continue') : t('Finish')}</button>
            </>
          ) : level === 3 && phase === 'reveal' ? (
            <div className="grid w-full grid-cols-2 gap-3">
              <button className="btn btn-ghost !text-red" onClick={() => { playSound('wrong'); record(FORGOT) }}>✗ {t('I forgot')}</button>
              <button className="btn" onClick={() => { playSound('correct'); record(1) }}>✓ {t('I remember')}</button>
            </div>
          ) : level === 3 ? (
            <button className="btn w-full !py-3.5 !text-lg" onClick={() => setPhase('reveal')}>👁 {t('Show the verse')}</button>
          ) : level === 0 ? (
            <button className="btn btn-ghost !px-3 !py-2 !text-xs" onClick={show}>👁 {t('Show')}</button>
          ) : (
            <>
              <div className="flex w-full items-center gap-3">
                <input
                  ref={inputRef} value={typed} onChange={(e) => onTyped(e.target.value)} {...answerInputProps}
                  onKeyDown={(e) => { if (e.key === 'Enter') check() }} enterKeyHint="go"
                  placeholder={level === 1 ? t('First letters of the next verse…') : t('How does the next verse begin?')} aria-label={t('Your answer')}
                  className={`card min-w-0 flex-1 p-3 text-lg font-bold focus:outline-none ${shake ? 'shake !border-red' : 'focus:border-blue'}`}
                />
                <button className="btn shrink-0" onClick={check}>{t('Check')}</button>
              </div>
              <div className="flex w-full items-center justify-between gap-3">
                <button className="btn btn-ghost !px-3 !py-2 !text-xs" onClick={show}>👁 {t('Show')}</button>
                <button className="btn btn-blue !px-3 !py-2 !text-sm" disabled={hinted} onClick={() => { setHinted(true) }}>💡 {t('Hint')}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
