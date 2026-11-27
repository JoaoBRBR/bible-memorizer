import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { db, newId } from '../lib/db'
import { lettersScore } from '../lib/letters'
import { initialOf } from '../lib/typing'
import { recordPlay, useCoachParams, useContinue } from '../lib/learning'

const PASS = 0.9

export default function LettersGame() {
  const { id = '', chunkId = '' } = useParams()
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  const [peeked, setPeeked] = useState<Set<string>>(new Set())
  const [done, setDone] = useState(false)
  const [change, setChange] = useState<'up' | 'down' | 'same'>('same')
  const { coached, stage } = useCoachParams()
  const goNext = useContinue(id)
  const startedAt = useRef(Date.now())

  if (memory === undefined) return <p className="text-muted">Loading…</p>
  const chunk = memory?.chunks.find((c) => c.id === chunkId)
  if (!memory || !chunk) return (
    <div className="flex flex-col gap-3"><Link to="/" className="text-blue">← Home</Link><p className="text-red">Chunk not found.</p></div>
  )

  const verses = chunk.segments.map((s) => ({ seg: s, words: s.text.split(/\s+/).filter(Boolean) }))
  const total = verses.reduce((n, v) => n + v.words.length, 0)
  const score = lettersScore(total, peeked.size)
  const pct = Math.round(score * 100)
  const passed = score >= PASS

  const peek = (key: string) => {
    if (done) return
    setPeeked((p) => (p.has(key) ? p : new Set(p).add(key)))
  }

  const finish = async () => {
    setDone(true)
    await db.attempts.add({
      id: newId(), memoryId: memory.id, chunkId: chunk.id, game: 'letters',
      accuracy: score, wpm: 0, durationMs: Date.now() - startedAt.current, hinted: peeked.size > 0, at: Date.now(),
    })
    const played = await recordPlay(
      {
        memoryId: memory.id, chunkId: chunk.id, game: 'letters', level: 0, score,
        segments: verses.map(({ seg, words }) => {
          const peekedHere = words.filter((_, wi) => peeked.has(`${seg.id}:${wi}`)).length
          return { segId: seg.id, score: words.length ? 1 - peekedHere / words.length : 1 }
        }),
      },
      coached ? { stage } : null,
    )
    if (played) setChange(played.change)
  }

  const retry = () => { setPeeked(new Set()); setDone(false); startedAt.current = Date.now() }

  return (
    <div className="flex flex-col gap-4 pb-32">
      <div className="flex items-center gap-3">
        <Link to={`/memory/${memory.id}`} className="text-2xl text-muted" aria-label="Close">✕</Link>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-green transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div>
        <p className="text-sm uppercase tracking-widest text-muted">First letters</p>
        <h1 className="text-2xl font-black">{chunk.title}</h1>
        {!done && <p className="mt-1 text-sm text-muted">Say each verse out loud from the letters. Tap a word only if you’re stuck.</p>}
      </div>

      <div className="flex flex-col gap-3">
        {verses.map(({ seg, words }) => (
          <div key={seg.id} className="card p-3 leading-10">
            <sup className="mr-2 font-black text-blue">{seg.chapter}:{seg.verse}</sup>
            {words.map((w, wi) => {
              const key = `${seg.id}:${wi}`
              const shown = done || peeked.has(key)
              const wasPeeked = peeked.has(key)
              return (
                <button
                  key={wi}
                  onClick={() => peek(key)}
                  disabled={done}
                  aria-label={shown ? w : 'Reveal word'}
                  className={`mr-1.5 inline-block rounded-lg px-1.5 py-0.5 align-baseline ${
                    shown
                      ? wasPeeked ? 'bg-gold/30' : done ? '' : 'bg-green-soft'
                      : 'min-w-8 border-2 border-line bg-snow text-center text-blue shadow-[0_2px_0_var(--color-line)] active:translate-y-0.5 active:shadow-none'
                  }`}
                >
                  {shown ? w : initialOf(w)}
                </button>
              )
            })}
          </div>
        ))}
      </div>

      {done && <p className="text-sm text-muted"><span className="rounded bg-gold/30 px-1">gold</span> = words you peeked at</p>}

      <div className={`fixed inset-x-0 bottom-0 z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${done ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bg-red/10') : 'border-line bg-white'}`}>
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          {!done ? (
            <>
              <div className="text-sm text-muted">{peeked.size} peek{peeked.size === 1 ? '' : 's'} · {total} words</div>
              <button className="btn" onClick={finish}>I said it all</button>
            </>
          ) : (
            <>
              <div className={passed ? 'text-green-dark' : 'text-red'}>
                <div className="text-xl font-black">{passed ? 'Great job!' : 'Keep going!'} {pct}%</div>
                <div className="text-sm">
                  {total - peeked.size}/{total} words without peeking
                  {change === 'up' ? ' · harder next time' : change === 'down' ? ' · easier next time' : ''}
                </div>
              </div>
              <div className="flex gap-2">
                {coached ? (
                  <>
                    <Link to={`/memory/${memory.id}`} className="btn btn-ghost">Path</Link>
                    <button className="btn" onClick={() => void goNext()}>Continue</button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-ghost" onClick={retry}>Retry</button>
                    <Link to={`/memory/${memory.id}`} className="btn">Done</Link>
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
