import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Link } from '../lib/nav'
import { exitTarget } from '../lib/navPlan'
import { db, newId, type Chunk, type Memory } from '../lib/db'
import { EndSound, playSound } from '../lib/sound'
import { markSlots, pickWindow } from '../lib/chunkOrder'
import { useT } from '../lib/i18n'
import { useContinue } from '../lib/learning'
import { shuffleUnsolved, verseScore } from '../lib/order'

export default function ChunkOrderGame() {
  const { id = '' } = useParams()
  const t = useT()
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  if (memory === undefined) return <p className="text-muted">{t('Loading…')}</p>
  if (!memory) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Memory not found.')}</p></div>
  )
  return <Round key={id} memory={memory} />
}

const label = (c: Chunk) => `${c.icon ? `${c.icon} ` : ''}${c.title}`

function Round({ memory }: { memory: Memory }) {
  const t = useT()
  const [run, setRun] = useState(0)
  return <Play key={run} memory={memory} onAgain={() => setRun((r) => r + 1)} t={t} />
}

function Play({ memory, onAgain, t }: { memory: Memory; onAgain: () => void; t: ReturnType<typeof useT> }) {
  const goNext = useContinue(memory.id)
  const startedAt = useRef(Date.now())
  const [chunks] = useState(() => pickWindow(memory.chunks))
  const expected = chunks.map((c) => c.id)
  const [bank] = useState(() => shuffleUnsolved(expected, (a) => a.join() === expected.join()))
  const [placed, setPlaced] = useState<(string | undefined)[]>(() => expected.map(() => undefined))
  const [firstCorrect, setFirstCorrect] = useState<number | null>(null)
  const [hints, setHints] = useState(0)
  const [shown, setShown] = useState(false)
  const [score, setScore] = useState<number | null>(null)

  const byId = new Map(chunks.map((c) => [c.id, c]))
  const marks = markSlots(expected, placed)
  const full = placed.every((p) => p !== undefined)
  const solved = marks.every((m) => m === true)
  const finished = score !== null
  const nextEmpty = placed.findIndex((p) => p === undefined)

  const finish = async (s: number) => {
    setScore(s)
    await db.attempts.add({
      id: newId(), memoryId: memory.id, chunkId: chunks[0].id, game: 'chunks', accuracy: s, wpm: 0,
      durationMs: Date.now() - startedAt.current, hinted: shown || hints > 0, at: Date.now(),
    })
  }

  const settle = (next: (string | undefined)[], extraHints = hints, wasShown = shown) => {
    setPlaced(next)
    if (next.some((p) => p === undefined)) return
    const right = markSlots(expected, next).filter((m) => m === true).length
    const first = firstCorrect ?? right
    setFirstCorrect(first)
    if (right !== expected.length) playSound('wrong')
    if (right === expected.length) void finish(verseScore(first, expected.length, wasShown, extraHints))
  }

  const place = (cid: string) => {
    if (finished || placed.includes(cid) || nextEmpty < 0) return
    const next = [...placed]
    next[nextEmpty] = cid
    settle(next)
  }
  const unplace = (slot: number) => {
    if (finished) return
    const next = [...placed]
    next[slot] = undefined
    setPlaced(next)
  }
  const hint = () => {
    if (finished) return
    const slot = marks.findIndex((m) => m !== true)
    if (slot < 0) return
    const next = placed.map((p) => (p === expected[slot] ? undefined : p)) // take it from where it was
    next[slot] = expected[slot]
    setHints((h) => h + 1)
    settle(next, hints + 1)
  }
  const show = () => { setShown(true); setPlaced(expected); void finish(0) }

  const pct = Math.round((score ?? 0) * 100)
  const passed = (score ?? 0) >= 0.85

  return (
    <div className="flex flex-col gap-4 pb-44">
      {finished && <EndSound passed={passed} />}
      <div className="flex items-center gap-3">
        <Link to={exitTarget(memory.id)} className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
        <p className="text-sm uppercase tracking-widest text-muted">{t('Chunk order')}</p>
      </div>
      <div>
        <h1 className="text-2xl font-black">{memory.title}</h1>
        <p className="mt-1 text-sm text-muted">{t('Put the chunks in the order they come in. Tap one to place it, tap a placed one to take it back.')}</p>
      </div>

      <ol className="flex flex-col gap-2">
        {expected.map((id, slot) => {
          const cid = placed[slot]
          const bad = marks[slot] === false && full
          return (
            <li key={id} className="flex items-center gap-2">
              <span className="w-6 text-right text-sm font-black text-muted">{slot + 1}</span>
              {cid === undefined ? (
                <span className={`h-12 flex-1 rounded-xl border-2 border-dashed ${slot === nextEmpty ? 'border-blue bg-blue-soft' : 'border-line bg-snow'}`} aria-label={t('Gap')} />
              ) : (
                <button
                  onClick={() => unplace(slot)}
                  className={`card min-h-12 flex-1 px-3 py-2 text-left font-bold ${finished || marks[slot] === true && full ? '!border-green !bg-green-soft' : bad ? '!border-red !bg-red/10 !text-red' : ''}`}
                >
                  {label(byId.get(cid)!)}
                </button>
              )}
            </li>
          )
        })}
      </ol>

      {!finished && (
        <div className="flex flex-col gap-2 pt-1">
          {bank.map((cid) => placed.includes(cid) ? null : (
            <button key={cid} onClick={() => place(cid)} className="card px-3 py-2 text-left font-bold">{label(byId.get(cid)!)}</button>
          ))}
        </div>
      )}

      <div className={`fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${
        finished ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bar-bad') : full && !solved ? 'border-red/20 bar-bad' : 'border-line bg-surface'}`}>
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3">
          {finished ? (
            <>
              <div className={passed ? 'text-green-dark' : 'text-red'}>
                <div className="text-xl font-black">{passed ? t('Great job!') : t('Keep going!')} {pct}%</div>
                <div className="text-sm">{shown ? t('{n} shown', { n: 1 }) : hints ? t(hints === 1 ? '{n} hint' : '{n} hints', { n: hints }) : t('Correct!')}</div>
              </div>
              <div className="flex w-full gap-2 [&>*]:flex-1 sm:w-auto sm:[&>*]:flex-none">
                <button className="btn btn-ghost" onClick={onAgain}>{t('Again')}</button>
                <button className="btn" onClick={() => void goNext()}>{t('Continue')}</button>
              </div>
            </>
          ) : (
            <>
              <button className="btn btn-ghost !px-3 !py-2 !text-xs" onClick={show}>👁 {t('Show')}</button>
              <div className="flex items-center gap-3">
                {full && !solved && <span className="text-sm font-black text-red">{t('Not quite: fix the red words')}</span>}
                <button className="btn btn-blue" onClick={hint}>💡 {t('Hint')}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
