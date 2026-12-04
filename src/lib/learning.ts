import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import { useNavigate } from './nav'
import { advanceStage, CLEAR_STAGE, isCleared, pickTarget, stageToPlay, stageUrl, tierOf, variantFor, type Candidate, type GameKind, type Reason, type Variant } from './coach'
import { ALL_CHUNK } from './scope'
import { countToday, justReachedGoal } from './daily'
import { db, type Attempt, type CardRecord, type CoachState, type Memory } from './db'
import { identityT, type TFn } from './lang'
import type { SegmentScore } from './segments'
import { useSettings } from '../store'
import { judgePace, msPerUnit, paceHistory, usePace } from './pace'
import { mastery, ratingFor, retrievability, reviewCard } from './srs'

export interface PlayResult {
  memoryId: string
  chunkId: string
  game: GameKind
  level: number
  /** One 0..1 score per verse that was played. */
  segments: SegmentScore[]
  /** Overall 0..1 score of the run. */
  score: number
  /** How long the run took and how many words (gaps for word order) it covered: gives your speed. */
  durationMs?: number
  units?: number
}

/**
 * Record a finished game: reschedule every verse that was played (FSRS), and, when the game was
 * started by the coach, move the chunk up or down the ladder.
 */
export async function recordPlay(r: PlayResult, coached: { stage: number } | null): Promise<{ stage: number; change: 'up' | 'down' | 'same' } | null> {
  const now = new Date()
  const tier = tierOf(r.game, r.level)
  usePace.getState().set(null)
  return db.transaction('rw', [db.cards, db.coach, db.attempts], async () => {
    // Speed against your own recent games of this kind on this chunk.
    const earlier = await db.attempts.where('chunkId').equals(r.chunkId).toArray()
    const pace = judgePace(
      paceHistory(earlier, r.game as Attempt['game'], now.getTime() - (r.durationMs ?? 0)),
      msPerUnit(r.durationMs ?? 0, r.units ?? 0),
    )
    usePace.getState().set(pace)
    for (const s of r.segments) {
      const existing = await db.cards.get(s.segId)
      // Right but slow: not yet Easy. It needs more practice.
      const score = pace === 'slower' ? Math.min(s.score, 0.9) : s.score
      const card = reviewCard(existing?.card ?? null, ratingFor(score, tier), now)
      await db.cards.put({ id: s.segId, memoryId: r.memoryId, chunkId: r.chunkId === ALL_CHUNK ? existing?.chunkId ?? r.chunkId : r.chunkId, card, due: card.due.getTime(), updatedAt: now.getTime() })
    }
    if (!coached) return null
    let next = advanceStage(coached.stage, r.score)
    if (pace === 'slower' && next.change === 'up') next = { stage: coached.stage, change: 'same' } // correct but slow: stay on this step
    const before = await db.coach.get(r.chunkId)
    const cleared = isCleared(next.stage, before?.cleared)
    await db.coach.put({ id: r.chunkId, memoryId: r.memoryId, stage: next.stage, plays: (before?.plays ?? 0) + 1, cleared, updatedAt: now.getTime() })
    return next
  })
}

export interface ChunkInfo extends Candidate {
  title: string
  icon?: string
  segmentCount: number
  /** Verses due right now. */
  dueCount: number
  stage: number
  /** Coached games so far (rotates the game variant). */
  plays: number
  /** Verses of this chunk that follow another verse of the memory (what comes next? needs at least one). */
  transitions: number
  /** Mean chance of remembering over reviewed verses, or null if none reviewed. */
  retention: number | null
  /** Has this chunk passed the bar that unlocks the next one? */
  cleared: boolean
  /** Steps still to go before the next chunk unlocks (0 once cleared). */
  stepsToClear: number
}

/** Pure: combine memories, cards and coach states into one row per chunk. */
export function computeChunkInfos(memories: Memory[], cards: CardRecord[], coaches: CoachState[], now: Date): ChunkInfo[] {
  const bySegment = new Map(cards.map((c) => [c.id, c]))
  const coachByChunk = new Map(coaches.map((c) => [c.id, c]))
  const clearedChunk = (id: string) => isCleared(coachByChunk.get(id)?.stage ?? 0, coachByChunk.get(id)?.cleared)
  const recent = [...memories].sort((a, b) => b.updatedAt - a.updatedAt)
  return recent.flatMap((m, mi) =>
    m.chunks.map((chunk, ci): ChunkInfo => {
      const recs = chunk.segments.map((s) => bySegment.get(s.id)).filter((x): x is CardRecord => !!x)
      const total = chunk.segments.length
      const dueTimes = recs.map((r) => r.card.due.getTime())
      return {
        memoryId: m.id,
        chunkId: chunk.id,
        order: mi * 1000 + ci,
        learned: recs.length > 0,
        dueAt: dueTimes.length ? Math.min(...dueTimes) : null,
        mastery: total ? recs.reduce((n, r) => n + mastery(r.card, now), 0) / total : 0,
        title: chunk.title,
        icon: chunk.icon,
        segmentCount: total,
        dueCount: recs.filter((r) => r.card.due.getTime() <= now.getTime()).length,
        stage: coachByChunk.get(chunk.id)?.stage ?? 0,
        plays: coachByChunk.get(chunk.id)?.plays ?? 0,
        retention: recs.length ? recs.reduce((n, r) => n + retrievability(r.card, now), 0) / recs.length : null,
        // Locked until the chunk before it is cleared. Practising it freely saves progress but doesn't unlock it.
        transitions: total - 1 + (ci > 0 ? 1 : 0),
        locked: ci > 0 && !clearedChunk(m.chunks[ci - 1].id),
        cleared: clearedChunk(chunk.id),
        stepsToClear: clearedChunk(chunk.id) ? 0 : Math.max(0, CLEAR_STAGE - (coachByChunk.get(chunk.id)?.stage ?? 0)),
      }
    }),
  )
}

export async function loadChunkInfos(memoryId?: string, now = new Date()): Promise<ChunkInfo[]> {
  const [memories, cards, coaches] = memoryId
    ? [await db.memories.get(memoryId).then((m) => (m ? [m] : [])), await db.cards.where('memoryId').equals(memoryId).toArray(), await db.coach.where('memoryId').equals(memoryId).toArray()]
    : [await db.memories.toArray(), await db.cards.toArray(), await db.coach.toArray()]
  return computeChunkInfos(memories, cards, coaches, now)
}

/** Live list of chunks with their learning state. `undefined` while loading. */
export const useChunkInfos = (memoryId?: string) => useLiveQuery(() => loadChunkInfos(memoryId), [memoryId])

export interface Plan { url: string; info: ChunkInfo; reason: Reason; stageLabelIndex: number; variant: Variant }

/** The coach's game for one specific chunk (what happens when you tap it on the path). */
export function planFor(info: ChunkInfo, reason: Reason = info.learned ? 'practice' : 'new'): Plan {
  const stage = stageToPlay(info.stage, info.retention)
  // Some games make no sense for a chunk (ordering verses needs at least two): rotate past them.
  let plays = info.plays
  for (let i = 0; i < 4 && !fits(variantFor(stage, plays), info); i++) plays++
  return { url: stageUrl(info.memoryId, info.chunkId, stage, plays), info, reason, stageLabelIndex: stage, variant: variantFor(stage, plays) }
}

const fits = (v: Variant, info: Pick<ChunkInfo, 'segmentCount' | 'transitions'>) =>
  (v.game !== 'versorder' || info.segmentCount >= 2) && (v.game !== 'next' || info.transitions >= 1)

/** The best thing to do next, in one memory or (without `memoryId`) across everything. */
export function planNext(infos: ChunkInfo[], now = new Date()): Plan | null {
  const pick = pickTarget(infos, now.getTime())
  if (!pick) return null
  return planFor(infos.find((i) => i.chunkId === pick.candidate.chunkId)!, pick.reason)
}

export async function loadPlan(memoryId?: string): Promise<Plan | null> {
  return planNext(await loadChunkInfos(memoryId))
}

/** Summary line for a start button. */
export function describePlan(plan: Plan | null, dueChunks: number, t: TFn = identityT): string {
  if (!plan) return t('Nothing to learn yet')
  if (plan.reason === 'due') return dueChunks > 1 ? t('{n} chunks to review', { n: dueChunks }) : t('1 chunk to review')
  if (plan.reason === 'new') return t('Learn: {title}', { title: plan.info.title })
  return t('Nothing due. Strengthen the weakest part')
}

/** Everything a finished game records: the attempt (for streak and goal) and the verse schedule. */
export async function finishRun(a: {
  memoryId: string
  chunkId: string
  game: GameKind
  level: number
  segments: SegmentScore[]
  score: number
  durationMs: number
  hinted: boolean
  weak?: string[]
  coached: { stage: number } | null
  /** Words played (gaps for word order): with the duration it gives your speed. */
  units: number
}): Promise<{ stage: number; change: 'up' | 'down' | 'same' } | null> {
  await db.attempts.add({
    id: crypto.randomUUID(), memoryId: a.memoryId, chunkId: a.chunkId, game: a.game as Attempt['game'], accuracy: a.score, wpm: 0,
    durationMs: a.durationMs, hinted: a.hinted, words: a.units, weakSegments: a.weak, at: Date.now(),
  })
  return recordPlay({ memoryId: a.memoryId, chunkId: a.chunkId, game: a.game, level: a.level, segments: a.segments, score: a.score, durationMs: a.durationMs, units: a.units }, a.coached)
}

/**
 * Info from the URL of a game page: `?coach=1&stage=3&level=2` for coached games, or
 * `?retry=1&level=2&only=id1,id2` for a retry of the missed verses.
 */
export function useCoachParams() {
  const [sp] = useSearchParams()
  const coached = sp.get('coach') === '1'
  const retry = sp.get('retry') === '1'
  const stage = Number(sp.get('stage') ?? 0)
  const levelParam = sp.get('level')
  const only = retry ? (sp.get('only') ?? '').split(',').filter(Boolean).map(decodeURIComponent) : null
  return {
    coached,
    retry,
    only,
    stage: Number.isFinite(stage) ? stage : 0,
    /** Level the coach (or the retry) wants, or null when playing freely. */
    forcedLevel: (coached || retry) && levelParam !== null && Number.isFinite(Number(levelParam)) ? Number(levelParam) : null,
  }
}

/**
 * "Continue" after a coached game: go to whatever the coach picks next in this memory, unless this
 * game just completed today's goal. Then pause on the "goal reached" screen (playing on is optional).
 */
export function useContinue(memoryId: string) {
  const navigate = useNavigate()
  return async () => {
    const goal = useSettings.getState().dailyGoal
    const times = (await db.attempts.orderBy('at').keys()) as number[]
    if (justReachedGoal(countToday(times), goal)) { navigate(`/done?m=${memoryId}`); return }
    const plan = await loadPlan(memoryId)
    navigate(plan ? plan.url : `/memory/${memoryId}`)
  }
}

/** Roll chunk rows up: overall mastery (weighted by verses) and how many chunks are due now. */
export function summarizeInfos(infos: ChunkInfo[], nowMs = Date.now()): { mastery: number; dueChunks: number; verses: number } {
  const verses = infos.reduce((n, i) => n + i.segmentCount, 0)
  return {
    verses,
    mastery: verses ? infos.reduce((n, i) => n + i.mastery * i.segmentCount, 0) / verses : 0,
    dueChunks: infos.filter((i) => !i.locked && i.learned && i.dueAt !== null && i.dueAt <= nowMs).length,
  }
}
