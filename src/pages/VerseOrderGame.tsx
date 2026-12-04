import { useLiveQuery } from 'dexie-react-hooks'
import { Reorder, useDragControls } from 'framer-motion'
import { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Link } from '../lib/nav'
import { showPath } from '../lib/viewState'
import { exitTarget } from '../lib/navPlan'
import PaceNote from '../components/PaceNote'
import Tip from '../components/Tip'
import { db, type Chunk, type Memory, type Segment } from '../lib/db'
import { EndSound, playSound } from '../lib/sound'
import { chunkOf } from '../lib/scope'
import { useT } from '../lib/i18n'
import { finishRun, useCoachParams, useContinue } from '../lib/learning'
import { shuffleUnsolved, verseScore } from '../lib/order'
import VerseWords from '../components/VerseWords'
import { emojiForVisibleWord, withEmojis } from '../lib/emojiCue'
import { useSettings } from '../store'

const PASS = 0.85

export default function VerseOrderGame() {
  const { id = '', chunkId = '' } = useParams()
  const t = useT()
  const [run, setRun] = useState(0)
  const memory = useLiveQuery(() => db.memories.get(id).then((m) => m ?? null), [id])
  if (memory === undefined) return <p className="text-muted">{t('Loading…')}</p>
  const chunk = chunkOf(memory, chunkId)
  if (!memory || !chunk) return (
    <div className="flex flex-col gap-3"><Link to="/memories" className="text-blue">← {t('My memories')}</Link><p className="text-red">{t('Chunk not found.')}</p></div>
  )
  if (chunk.segments.length < 2) return (
    <div className="flex flex-col gap-3">
      <Link to={exitTarget(memory.id)} className="text-blue">← {memory.title}</Link>
      <p className="text-muted">{t('This chunk has only one verse, so there is nothing to put in order.')}</p>
    </div>
  )
  return <Play key={`${id}:${chunkId}:${run}`} memory={memory} chunk={chunk} onAgain={() => setRun((r) => r + 1)} />
}

function Item({ seg, label, state, onUp, onDown }: {
  seg: Segment
  label: string | null
  state: 'plain' | 'ok' | 'bad'
  onUp: () => void
  onDown: () => void
}) {
  const controls = useDragControls()
  const t = useT()
  const emojiMode = useSettings((s) => s.emojiMode)
  const style = state === 'ok' ? '!border-green !bg-green-soft' : state === 'bad' ? '!border-red !bg-red/10' : ''
  return (
    <Reorder.Item value={seg.id} dragListener={false} dragControls={controls} className={`card flex items-stretch gap-2 p-2 ${style}`} whileDrag={{ scale: 1.03, zIndex: 5 }}>
      <button
        onPointerDown={(e) => controls.start(e)}
        className="flex w-10 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg text-2xl text-muted active:cursor-grabbing"
        aria-label={t('Drag to move')}
      >
        ⠿
      </button>
      <p className="min-w-0 flex-1 self-center py-1 leading-7">
        {label && <sup className="mr-2 font-black text-blue">{label}</sup>}<VerseWords seg={withEmojis(seg, emojiForVisibleWord(emojiMode))} />
      </p>
      <div className="flex shrink-0 flex-col justify-center">
        <button className="px-2 text-sm text-muted" onClick={onUp} aria-label={t('Move up')}>▲</button>
        <button className="px-2 text-sm text-muted" onClick={onDown} aria-label={t('Move down')}>▼</button>
      </div>
    </Reorder.Item>
  )
}

function Play({ memory, chunk, onAgain }: { memory: Memory; chunk: Chunk; onAgain: () => void }) {
  const t = useT()
  const { coached, stage } = useCoachParams()
  const goNext = useContinue(memory.id)
  const startedAt = useRef(Date.now())
  const expected = chunk.segments.map((s) => s.id)
  const byId = new Map(chunk.segments.map((s) => [s.id, s]))

  const [order, setOrder] = useState(() => shuffleUnsolved(expected, (a) => a.join() === expected.join()))
  const [marks, setMarks] = useState<Record<string, boolean> | null>(null) // set by Check, cleared on any move
  const [firstMarks, setFirstMarks] = useState<Record<string, boolean> | null>(null)
  const [shown, setShown] = useState(false)
  const [score, setScore] = useState<number | null>(null)
  const [change, setChange] = useState<'up' | 'down' | 'same'>('same')

  const finished = score !== null

  const finish = async (s: number, first: Record<string, boolean> | null, wasShown: boolean) => {
    setScore(s)
    const segments = expected.map((id) => ({ segId: id, score: wasShown ? 0 : first?.[id] ? 1 : 0.5 }))
    const played = await finishRun({
      memoryId: memory.id, chunkId: chunk.id, game: 'versorder', level: 0, segments, score: s,
      durationMs: Date.now() - startedAt.current, hinted: wasShown, coached: coached ? { stage } : null,
      units: chunk.segments.reduce((n, s) => n + s.text.split(/\s+/).filter(Boolean).length, 0),
    })
    if (played) setChange(played.change)
  }

  const move = (next: string[]) => { setOrder(next); setMarks(null) }
  const shift = (i: number, d: -1 | 1) => {
    const j = i + d
    if (finished || j < 0 || j >= order.length) return
    const next = [...order]
    ;[next[i], next[j]] = [next[j], next[i]]
    move(next)
  }

  const check = () => {
    const m = Object.fromEntries(order.map((id, i) => [id, id === expected[i]]))
    const right = Object.values(m).filter(Boolean).length
    const first = firstMarks ?? m
    setFirstMarks(first)
    setMarks(m)
    if (right !== expected.length) playSound('wrong')
    if (right === expected.length) void finish(verseScore(Object.values(first).filter(Boolean).length, expected.length, false, 0), first, false)
  }
  const show = () => { setShown(true); setOrder(expected); setMarks(null); void finish(0, firstMarks, true) }

  const pct = Math.round((score ?? 0) * 100)
  const passed = (score ?? 0) >= PASS
  const wrongShown = marks !== null && !finished && Object.values(marks).some((x) => !x)

  return (
    <div className="flex flex-col gap-4 pb-44">
      {finished && <EndSound passed={passed} />}
      <div className="flex items-center gap-3">
        <Link to={exitTarget(memory.id)} className="text-2xl text-muted" aria-label={t('Close')}>✕</Link>
        <p className="text-sm uppercase tracking-widest text-muted">{t('Verse order')}</p>
        {coached && <span className="ml-auto shrink-0 rounded-xl bg-blue-soft px-2.5 py-1 text-sm font-black text-blue">↕️ {t('Verse order')}</span>}
      </div>
      <div>
        <h1 className="text-2xl font-black">{chunk.icon && <span className="mr-2">{chunk.icon}</span>}{chunk.title}</h1>
      </div>

      {!finished && <Tip id="versorder">{t('The verses are shuffled. Drag them by the handle on the left into the right order, then check.')}</Tip>}

      <Reorder.Group axis="y" values={order} onReorder={(next) => { if (!finished) move(next) }} className="flex flex-col gap-2">
        {order.map((id, i) => {
          const seg = byId.get(id)!
          const state = finished ? 'ok' : marks === null ? 'plain' : marks[id] ? 'ok' : 'bad'
          return (
            <Item
              key={id} seg={seg} state={state}
              label={finished ? `${seg.chapter}:${seg.verse}` : null}
              onUp={() => shift(i, -1)} onDown={() => shift(i, 1)}
            />
          )
        })}
      </Reorder.Group>

      <div className={`fixed inset-x-0 bottom-[var(--kb-inset,0px)] z-10 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 ${
        finished ? (passed ? 'border-green-soft bg-green-soft' : 'border-red/20 bar-bad') : wrongShown ? 'border-red/20 bar-bad' : 'border-line bg-surface'}`}>
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3">
          {finished ? (
            <>
              <div className={passed ? 'text-green-dark' : 'text-red'}>
                <div className="text-xl font-black">{passed ? t('Great job!') : t('Keep going!')} {pct}%</div>
                <div className="text-sm">
                  {shown ? t('{n} shown', { n: 1 }) : t('Correct!')}
                  {change === 'up' ? ` · ${t('harder next time')}` : change === 'down' ? ` · ${t('easier next time')}` : ''}
                </div>
                <PaceNote />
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
          ) : (
            <>
              <button className="btn btn-ghost !px-3 !py-2 !text-xs" onClick={show}>👁 {t('Show')}</button>
              <div className="flex items-center gap-3">
                {wrongShown && <span className="text-sm font-black text-red">{t('Not quite: fix the red verses')}</span>}
                <button className="btn" onClick={check}>✓ {t('Check')}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
