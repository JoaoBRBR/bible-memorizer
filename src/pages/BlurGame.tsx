import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Link } from '../lib/nav'
import { showPath } from '../lib/viewState'
import { exitTarget } from '../lib/navPlan'
import PaceNote from '../components/PaceNote'
import { RetryBanner, RetryButton } from '../components/Retry'
import Tip from '../components/Tip'
import WordSlot from '../components/WordSlot'
import { db, type Chunk, type Memory } from '../lib/db'
import { EndSound, playSound } from '../lib/sound'
import { chunkOf } from '../lib/scope'
import { useT } from '../lib/i18n'
import { finishRun, useCoachParams, useContinue } from '../lib/learning'
import { markedIndices, scorableWords, useMarks } from '../lib/marks'
import { isScorable } from '../lib/fade'
import { pickVerseGaps, runScore } from '../lib/order'
import { restrictChunk, weakIds } from '../lib/retry'
import { blurPlan, blurScore } from '../lib/verseGames'
import { emojiForHiddenWord, emojiForVisibleWord } from '../lib/emojiCue'
import { useSettings } from '../store'

const PASS = 0.85

export default function BlurGame() {
  const { id = '', chunkId = '' } = useParams()
  const t = useT()
  const [run, setRun] = useState(0)
  const { retry, only } = useCoachParams()
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const marks = useMarks(id)
  if (memory === undefined || marks === undefined) return <p className="text-muted">{t('Loading…')}</p>
  const raw = chunkOf(memory, chunkId)
  if (!memory || !raw) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Chunk not found.')}</p></div>
  )
  const focusOf = (segId: string) => markedIndices(marks.get(segId))
  return <Blur key={`${id}:${chunkId}:${run}`} memory={memory} chunk={retry ? restrictChunk(raw, only) : raw} focusOf={focusOf} onAgain={() => setRun((r) => r + 1)} />
}

type Phase = 'read' | 'say' | 'missed'
interface Done { segId: string; score: number; words: number }

function Blur({ memory, chunk, focusOf, onAgain }: { memory: Memory; chunk: Chunk; focusOf: (segId: string) => number[]; onAgain: () => void }) {
  const t = useT()
  const { coached: coachedParam, retry, stage } = useCoachParams()
  const coached = coachedParam || retry
  const goNext = useContinue(memory.id)
  const emojiMode = useSettings((s) => s.emojiMode)
  const startedAt = useRef(Date.now())

  const [vi, setVi] = useState(0)
  const [step, setStep] = useState(0)
  const [phase, setPhase] = useState<Phase>('read')
  const [misses, setMisses] = useState(0)
  const [done, setDone] = useState<Done[]>([])
  const [finished, setFinished] = useState(false)
  const [change, setChange] = useState<'up' | 'down' | 'same'>('same')

  const seg = chunk.segments[vi]
  const total = chunk.segments.length
  const tokens = seg.text.split(/\s+/).filter(Boolean)
  const wordsOnly = scorableWords(seg.text)
  const plan = blurPlan(wordsOnly.length)
  // Which words are blurred at the current step (nested: later steps only add; missed words go first).
  const blurred = new Set(phase === 'say' ? pickVerseGaps(wordsOnly, plan[step] ?? 0, `${chunk.id}:${seg.id}`, focusOf(seg.id)) : [])

  const completeVerse = async (score: number) => {
    const all = [...done, { segId: seg.id, score, words: wordsOnly.length }]
    setDone(all)
    if (vi + 1 < total) {
      setVi(vi + 1); setStep(0); setPhase('read'); setMisses(0)
      return
    }
    setFinished(true)
    if (retry) return // a retry is only practice
    const segments = all.map((d) => ({ segId: d.segId, score: d.score }))
    const played = await finishRun({
      memoryId: memory.id, chunkId: chunk.id, game: 'blur', level: 0, segments, score: runScore(all),
      durationMs: Date.now() - startedAt.current, hinted: all.some((d) => d.score < 1), weak: weakIds(segments),
      coached: coachedParam ? { stage } : null, units: all.reduce((n, d) => n + d.words, 0),
    })
    if (played) setChange(played.change)
  }

  const gotIt = () => {
    playSound('correct')
    if (step + 1 < plan.length) { setStep(step + 1); return }
    void completeVerse(blurScore(misses, plan.length))
  }
  const miss = () => { playSound('wrong'); setMisses((m) => m + 1); setPhase('missed') }

  const score = runScore(done)
  const pct = Math.round(score * 100)
  const passed = score >= PASS
  const weak = weakIds(done.map((d) => ({ segId: d.segId, score: d.score })))
  const progress = Math.round(((finished ? total : vi) / total) * 100)
  const hiddenNow = plan[step] ?? 0

  let n = 0
  return (
    <div className="flex flex-col gap-4 pb-44">
      {finished && <EndSound passed={passed} />}
      <div className="flex items-center gap-3">
        <Link to={exitTarget(memory.id)} className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-green transition-all" style={{ width: `${progress}%` }} />
        </div>
        <span className="shrink-0 rounded-xl bg-blue-soft px-2.5 py-1 text-sm font-black text-blue">🌫️ {t('Blur')}</span>
      </div>
      <div>
        <h1 className="text-2xl font-black">{chunk.icon && <span className="mr-2">{chunk.icon}</span>}{chunk.title}</h1>
        <RetryBanner />
      </div>

      {!finished && vi === 0 && phase === 'read' && <Tip id="blur">{t('Read the verse, then start: a few words blur. Say the verse out loud and tell the truth. Each round hides more, until nothing is left.')}</Tip>}

      {!finished ? (
        <div className="card flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between text-sm text-muted">
            <span>{memory.bookName} {seg.chapter}:{seg.verse} · {t('Verse {a} of {b}', { a: vi + 1, b: total })}</span>
            {phase !== 'read' && <span className="font-black text-blue">{t('Round {a} of {b}', { a: step + 1, b: plan.length })}</span>}
          </div>
          <p className="text-xl font-bold leading-10">
            {tokens.map((w, i) => {
              const idx = isScorable(w) ? n++ : -1
              const hide = idx >= 0 && blurred.has(idx)
              const emoji = idx >= 0 ? seg.emojis?.[idx] : undefined
              // A blurred word keeps its emoji as a cue, except in the last round when everything is blurred.
              const showEmoji = emoji && (hide ? emojiForHiddenWord(emojiMode, step === plan.length - 1, false) : emojiForVisibleWord(emojiMode))
              return (
                <WordSlot key={i} emoji={showEmoji ? emoji : null}>
                  <span className={hide ? 'select-none rounded-md bg-line text-transparent blur-[7px]' : ''} aria-hidden={hide}>{w}</span>
                </WordSlot>
              )
            })}
          </p>
          {phase === 'say' && <p className="text-sm text-muted">{t(hiddenNow === 1 ? '{n} word is blurred.' : '{n} words are blurred.', { n: hiddenNow })}</p>}
          {phase === 'missed' && <p className="text-sm text-red">{t('Read it again, then try once more.')}</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {chunk.segments.map((s) => (
            <div key={s.id} className={`card p-3 ${weak.includes(s.id) ? '!border-gold' : ''}`}>
              <sup className="mr-2 font-black text-blue">{s.chapter}:{s.verse}</sup>{s.text}
              {weak.includes(s.id) && <span className="ml-2 text-sm">💡</span>}
            </div>
          ))}
        </div>
      )}

      <div className={`fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${
        finished ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bar-bad') : phase === 'missed' ? 'border-red/20 bar-bad' : 'border-line bg-surface'}`}>
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3">
          {finished ? (
            <>
              <div className={`min-w-0 ${passed ? 'text-green-dark' : 'text-red'}`}>
                <div className="text-xl font-black">{passed ? t('Great job!') : t('Keep going!')} {pct}%</div>
                <div className="text-sm">
                  {t(total === 1 ? '{n} verse' : '{n} verses', { n: total })}
                  {change === 'up' ? ` · ${t('harder next time')}` : change === 'down' ? ` · ${t('easier next time')}` : ''}
                </div>
                <PaceNote />
                <RetryButton ids={weak} level={0} />
              </div>
              <div className="flex w-full gap-2 [&>*]:flex-1 sm:w-auto sm:[&>*]:flex-none">
                {coached ? (
                  <>
                    <Link to={`/memory/${memory.id}`} onClick={() => showPath(memory.id)} className="btn btn-ghost">{t('Path')}</Link>
                    <button className="btn" onClick={() => void goNext()}>{t('Continue')}</button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-ghost" onClick={onAgain}>{t('Again')}</button>
                    <Link to={exitTarget(memory.id)} className="btn">{t('Done')}</Link>
                  </>
                )}
              </div>
            </>
          ) : phase === 'read' ? (
            <div className="flex w-full items-center gap-3">
              <button className="text-sm text-muted underline" onClick={() => void completeVerse(0)}>{t('Skip verse')}</button>
              <button className="btn flex-1 !py-3.5 !text-lg" onClick={() => setPhase('say')}>▶ {t('Start')}</button>
            </div>
          ) : phase === 'say' ? (
            <div className="grid w-full grid-cols-2 gap-3">
              <button className="btn btn-ghost !text-red" onClick={miss}>✗ {t('I forgot')}</button>
              <button className="btn" onClick={gotIt}>✓ {t('I remember')}</button>
            </div>
          ) : (
            <div className="grid w-full grid-cols-2 gap-3">
              <button className="btn btn-ghost" onClick={() => void completeVerse(0)}>{t('Skip verse')}</button>
              <button className="btn" onClick={() => setPhase('say')}>↻ {t('Again')}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
