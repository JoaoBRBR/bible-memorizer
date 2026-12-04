import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Link } from '../lib/nav'
import { showPath } from '../lib/viewState'
import { exitTarget } from '../lib/navPlan'
import { db, newId } from '../lib/db'
import { EndSound, playSound } from '../lib/sound'
import { chunkOf } from '../lib/scope'
import PaceNote from '../components/PaceNote'
import { RetryBanner, RetryButton } from '../components/Retry'
import { restrictChunk, weakIds } from '../lib/retry'
import Tip from '../components/Tip'
import { answerInputProps } from '../lib/inputProps'
import { emojiForVisibleWord } from '../lib/emojiCue'
import { useSettings } from '../store'
import { useT } from '../lib/i18n'
import { initials, scoreTyping, wordsPerMinute, type Op, type TypingResult } from '../lib/typing'
import { recordPlay, useCoachParams, useContinue } from '../lib/learning'
import { segmentScoresFromOps } from '../lib/segments'

const PASS = 0.9

const typedClass: Record<Op['kind'], string> = {
  correct: '',
  close: 'rounded bg-gold/30 px-0.5',
  wrong: 'rounded bg-red/20 px-0.5 text-red',
  extra: 'rounded bg-red/20 px-0.5 text-red line-through',
  missing: 'hidden',
}
const expectedClass: Record<Op['kind'], string> = {
  correct: '',
  close: 'rounded bg-gold/30 px-0.5',
  wrong: 'rounded bg-green-soft px-0.5',
  missing: 'rounded bg-green-soft px-0.5 underline decoration-red decoration-2',
  extra: 'hidden',
}

function Words({ ops, side }: { ops: Op[]; side: 'typed' | 'expected' }) {
  const classes = side === 'typed' ? typedClass : expectedClass
  return (
    <p className="leading-8">
      {ops.map((o, i) => (
        <span key={i} className={`${classes[o.kind]} ${classes[o.kind] === 'hidden' ? '' : 'mr-1.5 inline-block'}`}>
          {side === 'typed' ? o.typed : o.expected}
        </span>
      ))}
    </p>
  )
}

export default function TypeGame() {
  const { id = '', chunkId = '' } = useParams()
  const t = useT()
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const [typed, setTyped] = useState('')
  const [hint, setHint] = useState(false)
  const [hinted, setHinted] = useState(false)
  const [result, setResult] = useState<(TypingResult & { wpm: number; change?: 'up' | 'down' | 'same' }) | null>(null)
  const { coached: coachedParam, retry: isRetry, only, stage } = useCoachParams()
  const coached = coachedParam || isRetry
  const goNext = useContinue(id)
  const emojiMode = useSettings((s) => s.emojiMode)
  const startedAt = useRef<number | null>(null)

  if (memory === undefined) return <p className="text-muted">{t('Loading…')}</p>
  const rawChunk = chunkOf(memory, chunkId)
  const chunk = rawChunk && restrictChunk(rawChunk, only)
  if (!memory || !chunk) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Chunk not found.')}</p></div>
  )

  const expected = chunk.segments.map((s) => s.text).join(' ')
  // The emojis you put on words, in reading order: a gentle reminder of what is in there.
  const hintEmojis = chunk.segments.flatMap((s) => Object.entries(s.emojis ?? {}).sort((a, b) => Number(a[0]) - Number(b[0])).map(([, e]) => e))

  const onChange = (value: string) => {
    if (startedAt.current === null && value) startedAt.current = Date.now()
    setTyped(value)
  }

  const check = async () => {
    const durationMs = startedAt.current ? Date.now() - startedAt.current : 0
    const r = scoreTyping(expected, typed)
    const wpm = wordsPerMinute(typed.trim().length, durationMs)
    setResult({ ...r, wpm })
    if (isRetry) return // a retry is only practice
    await db.attempts.add({
      id: newId(), memoryId: memory.id, chunkId: chunk.id, game: 'type',
      accuracy: r.accuracy, wpm, durationMs, hinted, words: r.expectedCount, at: Date.now(),
    })
    const played = await recordPlay(
      { memoryId: memory.id, chunkId: chunk.id, game: 'type', level: 0, segments: segmentScoresFromOps(r.ops, chunk.segments), score: hinted ? Math.min(r.accuracy, 0.9) : r.accuracy, durationMs, units: r.expectedCount },
      coached ? { stage } : null,
    )
    if (played) setResult((prev) => (prev ? { ...prev, change: played.change } : prev))
  }

  const retry = () => {
    setTyped(''); setResult(null); setHint(false); setHinted(false); startedAt.current = null
  }

  const pct = result ? Math.round(result.accuracy * 100) : 0
  const passed = result ? result.accuracy >= PASS : false

  return (
    <div className="flex flex-col gap-4 pb-32">
      {result && <EndSound passed={passed} />}
      <div className="flex items-center gap-3">
        <Link to={exitTarget(memory.id)} className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-green transition-all" style={{ width: result ? `${pct}%` : typed ? '30%' : '0%' }} />
        </div>
      </div>

      <div>
        <p className="text-sm uppercase tracking-widest text-muted">{t('Type it from memory')}</p>
        <h1 className="text-2xl font-black">{chunk.title}</h1>
        <RetryBanner />
      </div>

      {!result && (
        <>
          {hint && (
            <div className="card bg-blue-soft p-3 leading-7 tracking-wide text-blue">
              <p>{initials(expected)}</p>
              {emojiForVisibleWord(emojiMode) && hintEmojis.length > 0 && <p className="mt-1 text-xl" aria-label={t('Your emojis')}>{hintEmojis.join(' ')}</p>}
            </div>
          )}
          <textarea
            value={typed}
            onChange={(e) => onChange(e.target.value)}
            autoFocus
            rows={7}
            {...answerInputProps}
            placeholder={t('Type the passage here…')}
            className="card w-full resize-none p-3 text-lg font-bold focus:border-blue focus:outline-none"
          />
          <Tip id="type">{t('Case, punctuation and accents don’t matter.')}</Tip>
        </>
      )}

      {result && (
        <>
          <div className="flex flex-col gap-2">
            <div>
              <h2 className="mb-1 text-sm uppercase tracking-widest text-muted">{t('You typed')}</h2>
              <div className="card p-3"><Words ops={result.ops} side="typed" /></div>
            </div>
            <div>
              <h2 className="mb-1 text-sm uppercase tracking-widest text-muted">{t('Correct text')}</h2>
              <div className="card p-3"><Words ops={result.ops} side="expected" /></div>
            </div>
          </div>
          <p className="text-sm text-muted">
            <span className="rounded bg-gold/30 px-1">{t('close')}</span> {t('= small typo (half credit)')} ·{' '}
            <span className="rounded bg-green-soft px-1 underline decoration-red decoration-2">{t('underlined')}</span> {t('= word you forgot')}
          </p>
        </>
      )}

      <div className={`fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${result ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bar-bad') : 'border-line bg-surface'}`}>
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3">
          {!result ? (
            <>
              <button className="btn btn-ghost" onClick={() => { setHint(!hint); setHinted(true) }}>{hint ? t('Hide hint') : `💡 ${t('Hint')}`}</button>
              <button className="btn" disabled={!typed.trim()} onClick={check}>{t('Check')}</button>
            </>
          ) : (
            <>
              <div className={passed ? 'text-green-dark' : 'text-red'}>
                <div className="text-xl font-black">{passed ? t('Great job!') : t('Keep going!')} {pct}%</div>
                <div className="text-sm">{t('{a}/{b} words right', { a: result.correct, b: result.expectedCount })}{result.wpm ? ` · ${t('{n} WPM', { n: result.wpm })}` : ''}{hinted ? ` · ${t('hint used')}` : ''}{result.change === 'up' ? ` · ${t('harder next time')}` : result.change === 'down' ? ` · ${t('easier next time')}` : ''}</div>
                <PaceNote />
                <RetryButton ids={weakIds(segmentScoresFromOps(result.ops, chunk.segments))} level={0} />
              </div>
              <div className="flex w-full gap-2 [&>*]:flex-1 sm:w-auto sm:[&>*]:flex-none">
                {coached ? (
                  <>
                    <Link to={`/memory/${memory.id}`} onClick={() => showPath(memory.id)} className="btn btn-ghost">{t('Path')}</Link>
                    <button className="btn" onClick={() => void goNext()}>{t('Continue')}</button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-ghost" onClick={retry}>{t('Retry')}</button>
                    <Link to={exitTarget(memory.id)} className="btn">{t('Done')}</Link>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
