import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'framer-motion'
import { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Link } from '../lib/nav'
import { showPath } from '../lib/viewState'
import { exitTarget } from '../lib/navPlan'
import PaceNote from '../components/PaceNote'
import { RetryBanner, RetryButton } from '../components/Retry'
import Tip from '../components/Tip'
import { db, type Chunk, type Memory } from '../lib/db'
import { EndSound, playSound } from '../lib/sound'
import { chunkOf } from '../lib/scope'
import { useT } from '../lib/i18n'
import { finishRun, useCoachParams, useContinue } from '../lib/learning'
import { restrictChunk, weakIds } from '../lib/retry'
import { cardScore } from '../lib/verseGames'
import ListenButton from '../components/ListenButton'
import VerseWords from '../components/VerseWords'
import { emojiForVisibleWord, withEmojis } from '../lib/emojiCue'
import { useSettings } from '../store'

const PASS = 0.85

export default function CardsGame() {
  const { id = '', chunkId = '' } = useParams()
  const t = useT()
  const { retry, only } = useCoachParams()
  const [run, setRun] = useState(0)
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  if (memory === undefined) return <p className="text-muted">{t('Loading…')}</p>
  const raw = chunkOf(memory, chunkId)
  if (!memory || !raw) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Chunk not found.')}</p></div>
  )
  return <Cards key={`${id}:${chunkId}:${run}`} memory={memory} chunk={retry ? restrictChunk(raw, only) : raw} onAgain={() => setRun((r) => r + 1)} />
}

type Phase = 'cue' | 'shown' | 'missed'
interface Done { segId: string; score: number; words: number }

function Cards({ memory, chunk, onAgain }: { memory: Memory; chunk: Chunk; onAgain: () => void }) {
  const t = useT()
  const { coached: coachedParam, retry, stage } = useCoachParams()
  const coached = coachedParam || retry
  const goNext = useContinue(memory.id)
  const emojiMode = useSettings((s) => s.emojiMode)
  const startedAt = useRef(Date.now())

  const [vi, setVi] = useState(0)
  const [phase, setPhase] = useState<Phase>('cue')
  const [misses, setMisses] = useState(0)
  const [done, setDone] = useState<Done[]>([])
  const [finished, setFinished] = useState(false)
  const [change, setChange] = useState<'up' | 'down' | 'same'>('same')

  const seg = chunk.segments[vi]
  const total = chunk.segments.length
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length

  const advance = async (score: number) => {
    const all = [...done, { segId: seg.id, score, words: words(seg.text) }]
    setDone(all)
    if (vi + 1 < total) {
      setVi(vi + 1); setPhase('cue'); setMisses(0)
      return
    }
    setFinished(true)
    if (retry) return // a retry is only practice
    const totalWords = all.reduce((n, d) => n + d.words, 0)
    const segments = all.map((d) => ({ segId: d.segId, score: d.score }))
    const played = await finishRun({
      memoryId: memory.id, chunkId: chunk.id, game: 'cards', level: 0, segments,
      score: totalWords ? all.reduce((n, d) => n + d.score * d.words, 0) / totalWords : 0,
      durationMs: Date.now() - startedAt.current, hinted: all.some((d) => d.score < 1), weak: weakIds(segments),
      coached: coachedParam ? { stage } : null, units: totalWords,
    })
    if (played) setChange(played.change)
  }

  const miss = () => { playSound('wrong'); setMisses((m) => m + 1); setPhase('missed') }
  const again = () => setPhase('cue')

  const totalWords = done.reduce((n, d) => n + d.words, 0)
  const score = totalWords ? done.reduce((n, d) => n + d.score * d.words, 0) / totalWords : 0
  const pct = Math.round(score * 100)
  const passed = score >= PASS
  const weak = weakIds(done.map((d) => ({ segId: d.segId, score: d.score })))
  const progress = Math.round(((finished ? total : vi) / total) * 100)

  return (
    <div className="flex flex-col gap-4 pb-44">
      {finished && <EndSound passed={passed} />}
      <div className="flex items-center gap-3">
        <Link to={exitTarget(memory.id)} className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-green transition-all" style={{ width: `${progress}%` }} />
        </div>
        <span className="shrink-0 rounded-xl bg-blue-soft px-2.5 py-1 text-sm font-black text-blue">🃏 {t('Card by card')}</span>
      </div>
      <div>
        <h1 className="text-2xl font-black">{chunk.icon && <span className="mr-2">{chunk.icon}</span>}{chunk.title}</h1>
        <RetryBanner />
      </div>

      {!finished && vi === 0 && phase === 'cue' && <Tip id="cards">{t('Say each verse out loud, then show it to check. If you got it, the next card slides in.')}</Tip>}

      {!finished ? (
        <AnimatePresence mode="wait">
          <motion.div
            key={vi}
            initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 320, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="card flex min-h-56 flex-col items-center justify-center gap-3 p-6 text-center"
          >
            <p className="text-sm uppercase tracking-widest text-muted">{t('Verse {a} of {b}', { a: vi + 1, b: total })}</p>
            <p className="text-3xl font-black text-blue">{memory.bookName} {seg.chapter}:{seg.verse}</p>
            {phase === 'cue' ? (
              <p className="text-muted">{t('Say it out loud.')}</p>
            ) : (
              <>
                <p className="text-xl font-bold leading-10"><VerseWords seg={withEmojis(seg, emojiForVisibleWord(emojiMode))} /></p>
                <ListenButton id={`card:${seg.id}`} parts={[seg.text]} label={t('Listen')} />
              </>
            )}
          </motion.div>
        </AnimatePresence>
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
          ) : phase === 'cue' ? (
            <button className="btn w-full !py-3.5 !text-lg" onClick={() => setPhase('shown')}>👁 {t('Show the verse')}</button>
          ) : phase === 'shown' ? (
            <div className="grid w-full grid-cols-2 gap-3">
              <button className="btn btn-ghost !text-red" onClick={miss}>✗ {t('Missed')}</button>
              <button className="btn" onClick={() => { playSound('correct'); void advance(cardScore(misses, false)) }}>✓ {t('I got it')}</button>
            </div>
          ) : (
            <div className="grid w-full grid-cols-2 gap-3">
              <button className="btn btn-ghost" onClick={() => void advance(cardScore(misses, true))}>{t('Next anyway')}</button>
              <button className="btn" onClick={again}>↻ {t('Again')}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
