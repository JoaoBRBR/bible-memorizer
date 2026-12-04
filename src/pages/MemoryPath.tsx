import { useState } from 'react'
import { useNavigate } from '../lib/nav'
import { useLiveQuery } from 'dexie-react-hooks'
import { hasChunkOrder } from '../lib/chunkOrder'
import { db, type Memory } from '../lib/db'
import { canTakeExam, examStatus, examUnlocked } from '../lib/exam'
import { useSettings } from '../store'
import { useT } from '../lib/i18n'
import { describePlan, planFor, planNext, summarizeInfos, useChunkInfos, type ChunkInfo } from '../lib/learning'

const SIZE = 88
const STROKE = 7
const RADIUS = (SIZE - STROKE) / 2
const CIRC = 2 * Math.PI * RADIUS

const pct = (m: number) => Math.round(m * 100)
const MASTERED = 0.95

type Look = { face: string; edge: string; ring: string }
const lookOf = (i: ChunkInfo): Look =>
  i.locked ? { face: 'var(--color-muted)', edge: 'var(--color-line)', ring: i.learned ? 'var(--color-muted)' : 'var(--color-line)' }
  : i.mastery >= MASTERED ? { face: 'var(--color-gold)', edge: '#e0a800', ring: 'var(--color-gold)' }
  : i.learned ? { face: 'var(--color-green)', edge: 'var(--color-green-dark)', ring: 'var(--color-green)' }
  : { face: 'var(--color-blue)', edge: 'var(--color-blue-dark)', ring: 'var(--color-blue)' }

export function startLabel(reason: 'due' | 'new' | 'practice' | undefined, anyLearned: boolean) {
  if (reason === 'due') return 'Review'
  if (reason === 'new') return anyLearned ? 'Learn next' : 'Start'
  return 'Practice'
}

export default function MemoryPath({ memory }: { memory: Memory }) {
  const t = useT()
  const navigate = useNavigate()
  const infos = useChunkInfos(memory.id)
  const [lockedHint, setLockedHint] = useState<string | null>(null)
  const exams = useLiveQuery(() => db.exams.where('memoryId').equals(memory.id).toArray(), [memory.id])
  const lang = useSettings((s) => s.lang)
  if (!infos) return <p className="text-muted">{t('Loading…')}</p>

  const now = Date.now()
  const plan = planNext(infos)
  const sum = summarizeInfos(infos, now)
  const anyLearned = infos.some((i) => i.learned)
  const label = t(startLabel(plan?.reason, anyLearned))

  return (
    <div className="flex flex-col gap-6 overflow-x-hidden">
      <div className="card flex flex-col gap-3 p-4">
        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm uppercase tracking-widest text-muted">{t('Memorized')}</span>
            <span className="font-black text-green-dark">{pct(sum.mastery)}%</span>
          </div>
          <div className="mt-1 h-3 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-green transition-all" style={{ width: `${pct(sum.mastery)}%` }} />
          </div>
        </div>
        <p className="text-sm text-muted">{describePlan(plan, sum.dueChunks, t)}</p>
        <button className="btn !py-3.5 !text-lg" disabled={!plan} onClick={() => plan && navigate(plan.url)}>▶ {label}</button>
      </div>

      {hasChunkOrder(memory.chunks) && (
        <button className="card flex items-center gap-3 p-3 text-left" onClick={() => navigate(`/memory/${memory.id}/chunks`)}>
          <span className="text-3xl" aria-hidden>🧩</span>
          <span>
            <span className="block font-black">{t('Chunk order')}</span>
            <span className="block text-sm text-muted">{t('Do you remember how the sections follow each other?')}</span>
          </span>
        </button>
      )}

      <p className="text-center text-sm text-muted">{t('Tap a level to play. The games start easy and get harder as you improve.')}</p>

      {lockedHint && <p role="status" className="card bg-blue-soft p-3 text-center text-sm text-blue">{lockedHint}</p>}

      <ol className="flex flex-col items-center gap-7 pb-6">
        {infos.map((info, i) => {
          const look = lookOf(info)
          const isCurrent = plan?.info.chunkId === info.chunkId
          const due = !info.locked && info.learned && info.dueAt !== null && info.dueAt <= now
          const offset = Math.round(Math.sin(i * 1.2) * 62)
          return (
            <li key={info.chunkId} className="flex w-44 flex-col items-center" style={{ transform: `translateX(${offset}px)` }}>
              {isCurrent && (
                <div className={`${info.mastery >= MASTERED ? 'mb-7' : 'mb-2'} animate-bounce rounded-xl border-2 border-line bg-surface px-3 py-1 text-sm font-black uppercase tracking-wider text-green-dark shadow-[0_2px_0_var(--color-line)]`}>
                  {label}
                </div>
              )}
              <div className="relative">
              {info.icon && (
                <span
                  className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-4xl leading-none ${offset > 0 ? '-left-11' : '-right-11'} ${info.locked ? 'opacity-40 grayscale' : ''}`}
                  aria-hidden
                >
                  {info.icon}
                </span>
              )}
              <button
                onClick={() => {
                  if (info.locked) { setLockedHint(t('Finish the chunk before this one to unlock it. You can still practise anything from Details.')); return }
                  setLockedHint(null)
                  navigate(planFor(info).url)
                }}
                aria-label={info.locked ? t('Locked') : t('Play {title}', { title: info.title })}
                className="relative rounded-full transition-transform active:scale-95"
                style={{ width: SIZE, height: SIZE }}
              >
                <svg width={SIZE} height={SIZE} className="absolute inset-0 -rotate-90" aria-hidden>
                  <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke="var(--color-line)" strokeWidth={STROKE} />
                  <circle
                    cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke={look.ring} strokeWidth={STROKE} strokeLinecap="round"
                    strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - Math.max(0.001, info.mastery))}
                    style={{ transition: 'stroke-dashoffset .6s' }}
                  />
                </svg>
                <span
                  className="absolute flex items-center justify-center rounded-full text-3xl font-black text-white"
                  style={{ inset: STROKE + 5, background: look.face, boxShadow: `0 5px 0 ${look.edge}` }}
                >
                  {info.locked ? '🔒' : i + 1}
                </span>
                {info.mastery >= MASTERED && <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 text-2xl leading-none" aria-label={t('Memorized')}>👑</span>}
                {due && <span className="absolute -right-1 top-0 h-5 w-5 rounded-full border-2 border-white bg-red" aria-label={t('Due for review')} />}
              </button>
              </div>
              <div className="mt-3 text-center">
                <div className="line-clamp-2 text-sm font-extrabold leading-tight">{info.title}</div>
                <div className="mt-0.5 text-xs text-muted">
                  {info.locked ? (info.learned ? `${pct(info.mastery)}%` : '') : !info.learned ? t('New') : due ? <span className="text-red">{t('Due')} · {pct(info.mastery)}%</span> : `${pct(info.mastery)}%`}
                </div>
                {info.locked ? (
                  <div className="mt-0.5 text-xs text-muted/80">{t('Locked')}</div>
                ) : (
                  <div className="mt-0.5 text-xs text-muted/80" title={t('The game the coach will start for this level')}>
                    {planFor(info).variant.emoji} {t(planFor(info).variant.label)}
                  </div>
                )}
                {!info.locked && !info.cleared && infos[i + 1]?.locked && (
                  <div className="mt-0.5 text-xs font-extrabold text-blue">
                    🔓 {t(info.stepsToClear === 1 ? '{n} step to unlock the next' : '{n} steps to unlock the next', { n: info.stepsToClear })}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      {exams && (() => {
        const cleared = infos.filter((i) => i.cleared).length
        const unlocked = examUnlocked(infos.map((i) => i.cleared))
        const status = examStatus(exams)
        const date = (ms: number) => new Date(ms).toLocaleDateString(lang === 'pt' ? 'pt-BR' : 'en')
        const open = canTakeExam(unlocked, status)
        const body = !unlocked
          ? { icon: '🔒', title: t('Final test'), text: `${t('Clear every chunk to unlock it ({a}/{b})', { a: cleared, b: infos.length })} · ${t('You can practise it from Details.')}` }
          : status.state === 'passed'
            ? { icon: '👑', title: t('Passed on {date}', { date: date(status.lastPassAt) }), text: t('{score} · {mode} · next test on {next}', { score: `${Math.round(status.score * 100)}%`, mode: status.mode === 'full' ? t('typed in full') : t('first letters'), next: date(status.dueAt) }) }
            : status.triedToday
              ? { icon: '🏁', title: t('Final test'), text: t('You already took it today. Come back tomorrow.') }
              : status.state === 'due'
                ? { icon: '⏳', title: t('Time to prove it again'), text: t('Your last pass was on {date}.', { date: date(status.lastPassAt) }) }
                : { icon: '🏁', title: t('Final test'), text: t('Prove that you remember the whole memory.') }
        return (
          <button
            disabled={!open}
            onClick={() => navigate(`/memory/${memory.id}/exam`)}
            className={`card flex items-center gap-3 p-4 text-left ${open ? 'card-selected' : 'opacity-80'}`}
          >
            <span className="text-3xl" aria-hidden>{body.icon}</span>
            <span>
              <span className="block font-black">{body.title}</span>
              <span className="block text-sm text-muted">{body.text}</span>
            </span>
          </button>
        )
      })()}
    </div>
  )
}
