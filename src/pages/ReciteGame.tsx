import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Link } from '../lib/nav'
import { showPath } from '../lib/viewState'
import { exitTarget } from '../lib/navPlan'
import PaceNote from '../components/PaceNote'
import { RetryBanner, RetryButton } from '../components/Retry'
import Tip from '../components/Tip'
import { db, newId, type Chunk, type MarkRecord, type Memory } from '../lib/db'
import { EndSound, playSound } from '../lib/sound'
import { chunkOf } from '../lib/scope'
import { isScorable } from '../lib/fade'
import { useT } from '../lib/i18n'
import { recordPlay, useCoachParams, useContinue } from '../lib/learning'
import { markedIndices, saveMarks, toggleMark, useMarks, type MarkedWord } from '../lib/marks'
import { RATE_KEYS, RATE_SCORE, RECITE_MAX, cueFor, newlyMarked, reciteLevelLabel, reciteScores, type RateKey } from '../lib/recite'
import { restrictChunk, weakIds } from '../lib/retry'
import ListenButton from '../components/ListenButton'
import { WordWithEmoji } from '../components/VerseWords'
import { emojiForVisibleWord } from '../lib/emojiCue'
import { useSettings } from '../store'

export default function ReciteGame() {
  const { id = '', chunkId = '' } = useParams()
  const t = useT()
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const marks = useMarks(id)
  const { retry, only } = useCoachParams()
  if (memory === undefined || marks === undefined) return <p className="text-muted">{t('Loading…')}</p>
  const raw = chunkOf(memory, chunkId)
  if (!memory || !raw) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Chunk not found.')}</p></div>
  )
  return <Recite key={`${id}:${chunkId}`} memory={memory} chunk={retry ? restrictChunk(raw, only) : raw} marks={marks} />
}

type Phase = 'cue' | 'reveal' | 'rated'

function Recite({ memory, chunk, marks }: { memory: Memory; chunk: Chunk; marks: Map<string, MarkRecord> }) {
  const t = useT()
  const { coached: coachedParam, retry, stage, forcedLevel } = useCoachParams()
  const coached = coachedParam || retry
  const goNext = useContinue(memory.id)
  const emojiMode = useSettings((s) => s.emojiMode)
  const startedAt = useRef(Date.now())

  const [level, setLevel] = useState(forcedLevel ?? 0)
  const [phase, setPhase] = useState<Phase>('cue')
  const [marking, setMarking] = useState(false)
  const [draft, setDraft] = useState<Record<string, MarkedWord[]>>({})
  const [rate, setRate] = useState<RateKey | null>(null)
  const [change, setChange] = useState<'up' | 'down' | 'same'>('same')
  const [scores, setScores] = useState<{ segId: string; score: number }[]>([])

  const verses = chunk.segments.map((seg) => ({ seg, words: seg.text.split(/\s+/).filter(Boolean) }))
  const emojiOn = (e: string | undefined) => (e && emojiForVisibleWord(emojiMode) ? e : undefined)
  const wordsOf = (segId: string): MarkedWord[] => draft[segId] ?? marks.get(segId)?.words ?? []
  const added = Object.fromEntries(verses.map(({ seg }) => [seg.id, newlyMarked(marks.get(seg.id)?.words ?? [], wordsOf(seg.id))]))
  const unitsAll = verses.reduce((n, v) => n + v.words.length, 0)
  const totalAdded = Object.values(added).reduce((n, x) => n + x, 0)

  const toggle = (segId: string, scorableIndex: number) => setDraft((d) => ({ ...d, [segId]: toggleMark(wordsOf(segId), scorableIndex) }))

  const finish = async (r: RateKey) => {
    setRate(r)
    setPhase('rated')
    setMarking(false)
    const segs = reciteScores(r, chunk.segments, added)
    setScores(segs)
    for (const { seg } of verses) if (draft[seg.id]) await saveMarks(memory.id, seg.id, draft[seg.id])
    if (retry) return // a retry is only practice
    await db.attempts.add({
      id: newId(), memoryId: memory.id, chunkId: chunk.id, game: 'recite', accuracy: RATE_SCORE[r], wpm: 0,
      durationMs: Date.now() - startedAt.current, hinted: false, weakSegments: weakIds(segs), words: unitsAll, at: Date.now(),
    })
    const played = await recordPlay(
      { memoryId: memory.id, chunkId: chunk.id, game: 'recite', level, segments: segs, score: RATE_SCORE[r], durationMs: Date.now() - startedAt.current, units: unitsAll },
      coached ? { stage } : null,
    )
    if (played) setChange(played.change)
  }

  const again = () => {
    setPhase('cue'); setMarking(false); setDraft({}); setRate(null); setChange('same'); setScores([]); startedAt.current = Date.now()
  }

  const rateLabel: Record<RateKey, string> = { missed: t('Missed'), hard: t('Hard'), good: t('Good'), easy: t('Easy') }
  const rateStyle: Record<RateKey, string> = {
    missed: 'btn-ghost !text-red', hard: 'btn-ghost !text-gold', good: 'btn-blue', easy: '',
  }
  const passed = rate === 'good' || rate === 'easy'

  return (
    <div className="flex flex-col gap-4 pb-44">
      {phase === 'rated' && rate && <EndSound passed={passed} />}
      <div className="flex items-center gap-3">
        <Link to={exitTarget(memory.id)} className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
        <p className="text-sm uppercase tracking-widest text-muted">{t('Recite')}</p>
      </div>
      <div>
        <h1 className="text-2xl font-black">{chunk.icon && <span className="mr-2">{chunk.icon}</span>}{chunk.title}</h1>
        <RetryBanner />
        {coached ? (
          <p className="mt-1 text-sm text-muted">{retry ? '' : `${t('Picked for you')} · `}{t('Cue')}: {reciteLevelLabel(level, t)}</p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2 text-sm" role="radiogroup" aria-label={t('Cue')}>
            {Array.from({ length: RECITE_MAX + 1 }, (_, l) => (
              <button
                key={l} role="radio" aria-checked={l === level} disabled={phase !== 'cue'}
                onClick={() => setLevel(l)}
                className={`rounded-lg border-2 px-2.5 py-1 ${l === level ? 'border-blue bg-blue-soft text-blue' : 'border-line text-muted'}`}
              >
                {reciteLevelLabel(l, t)}
              </button>
            ))}
          </div>
        )}
      </div>

      {phase !== 'cue' && <ListenButton id={`recite:${chunk.id}`} parts={chunk.segments.map((s) => s.text)} label={t('Listen')} className="self-start" />}
      {phase === 'cue' && <Tip id="recite">{t('Say the passage out loud from memory, then reveal the text and be honest about how it went.')}</Tip>}
      {phase === 'reveal' && marking && <p className="card bg-gold/20 p-3 text-sm">{t('Tap the words you missed. Tap again to unmark.')}</p>}

      <div className="flex flex-col gap-3">
        {verses.map(({ seg, words }) => {
          const revealed = phase !== 'cue'
          const cue = cueFor(seg.text, level)
          const marked = new Set(wordsOf(seg.id).map((w) => w.i))
          let n = 0
          return (
            <div key={seg.id} className="card p-3 leading-[2.4rem]">
              <sup className="mr-2 font-black text-blue">{seg.chapter}:{seg.verse}</sup>
              {!revealed ? (
                <span className="text-lg font-bold text-muted">{cue || '· · ·'}</span>
              ) : (
                words.map((w, wi) => {
                  const idx = isScorable(w) ? n++ : -1
                  const isMarked = idx >= 0 && marked.has(idx)
                  if (marking && idx >= 0) {
                    return (
                      <button
                        key={wi} onClick={() => toggle(seg.id, idx)} aria-pressed={isMarked}
                        className={`mr-1.5 inline-block rounded-lg border-2 px-1.5 text-lg ${isMarked ? 'border-gold bg-gold/30 font-black' : 'border-line bg-snow'}`}
                      >
                        <WordWithEmoji word={w} emoji={emojiOn(seg.emojis?.[idx])} />
                      </button>
                    )
                  }
                  return <span key={wi} className={`mr-1.5 inline-block text-lg ${isMarked ? 'rounded-lg bg-gold/30 px-1 font-black' : ''}`}><WordWithEmoji word={w} emoji={emojiOn(idx >= 0 ? seg.emojis?.[idx] : undefined)} /></span>
                })
              )}
            </div>
          )
        })}
      </div>

      {phase === 'rated' && <p className="text-sm text-muted"><span className="rounded bg-gold/30 px-1">{t('gold')}</span> {t('= words you marked as missed')}</p>}

      <div className={`fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${
        phase === 'rated' ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bar-bad') : 'border-line bg-surface'}`}>
        <div className="mx-auto flex max-w-2xl flex-col gap-3">
          {phase === 'cue' && <button className="btn w-full !py-3.5 !text-lg" onClick={() => setPhase('reveal')}>👁 {t('Show the text')}</button>}

          {phase === 'reveal' && marking && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted">{t(totalAdded === 1 ? '{n} word marked' : '{n} words marked', { n: totalAdded })}</span>
              <button className="btn" onClick={() => setMarking(false)}>{t('Done marking')}</button>
            </div>
          )}

          {phase === 'reveal' && !marking && (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-extrabold">{t('How did it go?')}</span>
                <button className="text-sm font-black text-blue underline" onClick={() => setMarking(true)}>✎ {t('Mark what I missed')}{totalAdded ? ` (${totalAdded})` : ''}</button>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {RATE_KEYS.map((k) => (
                  <button key={k} className={`btn ${rateStyle[k]} !px-1 !py-2.5 !text-sm`} onClick={() => void finish(k)}>{rateLabel[k]}</button>
                ))}
              </div>
            </>
          )}

          {phase === 'rated' && rate && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className={`min-w-0 ${passed ? 'text-green-dark' : 'text-red'}`}>
                <div className="text-xl font-black">{passed ? t('Great job!') : t('Keep going!')} · {rateLabel[rate]}</div>
                <div className="text-sm">
                  {t(totalAdded === 1 ? '{n} word marked' : '{n} words marked', { n: totalAdded })}
                  {change === 'up' ? ` · ${t('harder next time')}` : change === 'down' ? ` · ${t('easier next time')}` : ''}
                </div>
                <PaceNote />
                <RetryButton ids={weakIds(scores)} level={level} />
              </div>
              <div className="flex w-full gap-2 [&>*]:flex-1 sm:w-auto sm:[&>*]:flex-none">
                {coached ? (
                  <>
                    <Link to={`/memory/${memory.id}`} onClick={() => showPath(memory.id)} className="btn btn-ghost">{t('Path')}</Link>
                    <button className="btn" onClick={() => void goNext()}>{t('Continue')}</button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-ghost" onClick={again}>{t('Again')}</button>
                    <Link to={exitTarget(memory.id)} className="btn">{t('Done')}</Link>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
