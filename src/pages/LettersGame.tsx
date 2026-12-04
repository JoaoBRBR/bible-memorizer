import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Link } from '../lib/nav'
import { showPath } from '../lib/viewState'
import { exitTarget } from '../lib/navPlan'
import GameBadge from '../components/GameBadge'
import WordSlot from '../components/WordSlot'
import Tip from '../components/Tip'
import PaceNote from '../components/PaceNote'
import { RetryBanner, RetryButton } from '../components/Retry'
import { restrictChunk, weakIds } from '../lib/retry'
import { db, newId } from '../lib/db'
import { EndSound, playSound } from '../lib/sound'
import { chunkOf } from '../lib/scope'
import { useT } from '../lib/i18n'
import { lettersScore } from '../lib/letters'
import { initialOf } from '../lib/typing'
import { emojiForHiddenWord, emojiForVisibleWord } from '../lib/emojiCue'
import { emojiAt, wordTokens } from '../lib/wordEmoji'
import { useSettings } from '../store'
import { recordPlay, useCoachParams, useContinue } from '../lib/learning'

const PASS = 0.9

export default function LettersGame() {
  const { id = '', chunkId = '' } = useParams()
  const t = useT()
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const [peeked, setPeeked] = useState<Set<string>>(new Set())
  const [done, setDone] = useState(false)
  const [change, setChange] = useState<'up' | 'down' | 'same'>('same')
  const { coached: coachedParam, retry: isRetry, only, stage } = useCoachParams()
  const coached = coachedParam || isRetry
  const goNext = useContinue(id)
  const emojiMode = useSettings((s) => s.emojiMode)
  const startedAt = useRef(Date.now())

  if (memory === undefined) return <p className="text-muted">{t('Loading…')}</p>
  const rawChunk = chunkOf(memory, chunkId)
  const chunk = rawChunk && restrictChunk(rawChunk, only)
  if (!memory || !chunk) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Chunk not found.')}</p></div>
  )

  const verses = chunk.segments.map((s) => ({ seg: s, words: s.text.split(/\s+/).filter(Boolean) }))
  const total = verses.reduce((n, v) => n + v.words.length, 0)
  const segScores = verses.map(({ seg, words }) => {
    const peekedHere = words.filter((_, wi) => peeked.has(`${seg.id}:${wi}`)).length
    return { segId: seg.id, score: words.length ? 1 - peekedHere / words.length : 1 }
  })
  const score = lettersScore(total, peeked.size)
  const pct = Math.round(score * 100)
  const passed = score >= PASS

  const peek = (key: string) => {
    if (done) return
    setPeeked((p) => (p.has(key) ? p : new Set(p).add(key)))
  }

  const finish = async () => {
    setDone(true)
    if (isRetry) return // a retry is only practice
    await db.attempts.add({
      id: newId(), memoryId: memory.id, chunkId: chunk.id, game: 'letters',
      accuracy: score, wpm: 0, durationMs: Date.now() - startedAt.current, hinted: peeked.size > 0, words: total, at: Date.now(),
    })
    const played = await recordPlay(
      {
        memoryId: memory.id, chunkId: chunk.id, game: 'letters', level: 0, score,
        segments: segScores,
        durationMs: Date.now() - startedAt.current,
        units: total,
      },
      coached ? { stage } : null,
    )
    if (played) setChange(played.change)
  }

  const again = () => { setPeeked(new Set()); setDone(false); startedAt.current = Date.now() }

  return (
    <div className="flex flex-col gap-4 pb-32">
      {done && <EndSound passed={passed} />}
      <div className="flex items-center gap-3">
        <Link to={exitTarget(memory.id)} className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-green transition-all" style={{ width: `${pct}%` }} />
        </div>
        <GameBadge emoji="🔤" name={t('First letters · tap to peek')} />
      </div>

      <div>
        <p className="text-sm uppercase tracking-widest text-muted">{t('First letters')}</p>
        <h1 className="text-2xl font-black">{chunk.title}</h1>
        <RetryBanner />
        {!done && <Tip id="letters" className="mt-1">{t('Say each verse out loud from the letters. Tap a word only if you’re stuck.')}</Tip>}
      </div>

      <div className="flex flex-col gap-3">
        {verses.map(({ seg, words }) => (
          <div key={seg.id} className="card p-3 leading-10">
            <sup className="mr-2 font-black text-blue">{seg.chapter}:{seg.verse}</sup>
            {words.map((w, wi) => {
              const key = `${seg.id}:${wi}`
              const shown = done || peeked.has(key)
              const wasPeeked = peeked.has(key)
              const emoji = emojiAt(seg, wordTokens(seg.text)[wi]?.index ?? null)
              const showEmoji = emoji && (shown ? emojiForVisibleWord(emojiMode) : emojiForHiddenWord(emojiMode, false, false))
              return (
                <WordSlot key={wi} emoji={showEmoji ? emoji : null}>
                <button
                  onClick={() => peek(key)}
                  disabled={done}
                  aria-label={shown ? w : t('Reveal word')}
                  className={`inline-block rounded-lg px-1.5 py-0.5 ${
                    shown
                      ? wasPeeked ? 'bg-gold/30' : done ? '' : 'bg-green-soft'
                      : 'min-w-8 border-2 border-line bg-snow text-center text-blue shadow-[0_2px_0_var(--color-line)] active:translate-y-0.5 active:shadow-none'
                  }`}
                >
                  {shown ? w : initialOf(w)}
                </button>
                </WordSlot>
              )
            })}
          </div>
        ))}
      </div>

      {done && <p className="text-sm text-muted"><span className="rounded bg-gold/30 px-1">{t('gold')}</span> {t('= words you peeked at')}</p>}

      <div className={`fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${done ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bar-bad') : 'border-line bg-surface'}`}>
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3">
          {!done ? (
            <>
              <div className="text-sm text-muted">{t(peeked.size === 1 ? '{n} peek' : '{n} peeks', { n: peeked.size })} · {t('{n} words', { n: total })}</div>
              <button className="btn" onClick={finish}>{t('I said it all')}</button>
            </>
          ) : (
            <>
              <div className={passed ? 'text-green-dark' : 'text-red'}>
                <div className="text-xl font-black">{passed ? t('Great job!') : t('Keep going!')} {pct}%</div>
                <div className="text-sm">
                  {t('{a}/{b} words without peeking', { a: total - peeked.size, b: total })}
                  {change === 'up' ? ` · ${t('harder next time')}` : change === 'down' ? ` · ${t('easier next time')}` : ''}
                </div>
                <PaceNote />
                <RetryButton ids={weakIds(segScores)} level={0} />
              </div>
              <div className="flex w-full gap-2 [&>*]:flex-1 sm:w-auto sm:[&>*]:flex-none">
                {coached ? (
                  <>
                    <Link to={`/memory/${memory.id}`} onClick={() => showPath(memory.id)} className="btn btn-ghost">{t('Path')}</Link>
                    <button className="btn" onClick={() => void goNext()}>{t('Continue')}</button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-ghost" onClick={again}>{t('Retry')}</button>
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
