import type { Tier } from './srs'

export type GameKind = 'order' | 'fade-letters' | 'fade-type' | 'type' | 'letters'

export interface Stage { game: GameKind; level: number; tier: Tier; label: string }

/** From easiest to hardest. The coach walks a chunk up (or back down) this ladder. */
export const LADDER: Stage[] = [
  { game: 'order', level: 0, tier: 1, label: 'Word order, a few gaps' },
  { game: 'order', level: 2, tier: 1, label: 'Word order, more gaps' },
  { game: 'fade-letters', level: 0, tier: 2, label: 'First letters' },
  { game: 'fade-letters', level: 2, tier: 2, label: 'First letters, fading' },
  { game: 'fade-type', level: 1, tier: 2, label: 'Typing, fading' },
  { game: 'fade-type', level: 3, tier: 2, label: 'Typing, mostly hidden' },
  { game: 'fade-letters', level: 5, tier: 3, label: 'First letters from memory' },
  { game: 'fade-type', level: 5, tier: 3, label: 'Typing from memory' },
  { game: 'type', level: 0, tier: 3, label: 'Free recall' },
]
export const MAX_STAGE = LADDER.length - 1

/** How demanding a game is when played freely (outside the coach). */
export function tierOf(game: GameKind, level: number): Tier {
  switch (game) {
    case 'order': return 1
    case 'letters': return 2
    case 'type': return 3
    case 'fade-letters':
    case 'fade-type': return level >= 4 ? 3 : 2
  }
}

export const STAGE_UP_AT = 0.85
export const STAGE_DOWN_BELOW = 0.5

export function advanceStage(stage: number, score: number): { stage: number; change: 'up' | 'down' | 'same' } {
  if (score >= STAGE_UP_AT && stage < MAX_STAGE) return { stage: stage + 1, change: 'up' }
  if (score < STAGE_DOWN_BELOW && stage > 0) return { stage: stage - 1, change: 'down' }
  return { stage, change: 'same' }
}

/** Stage to play now: the saved one, but back off a step when the verses have been fading from memory. */
export function stageToPlay(saved: number, meanRetrievability: number | null): number {
  const clamped = Math.min(Math.max(saved, 0), MAX_STAGE)
  if (meanRetrievability !== null && meanRetrievability < 0.7) return Math.max(0, clamped - 1)
  return clamped
}

/** Route for a stage. `coach=1` makes the game report back to the coach and show "Continue". */
export function stageUrl(memoryId: string, chunkId: string, stage: number): string {
  const s = LADDER[Math.min(Math.max(stage, 0), MAX_STAGE)]
  const q = `?coach=1&stage=${stage}&level=${s.level}`
  switch (s.game) {
    case 'order': return `/memory/${memoryId}/order/${chunkId}${q}`
    case 'fade-letters': return `/memory/${memoryId}/fade/${chunkId}/letters${q}`
    case 'fade-type': return `/memory/${memoryId}/fade/${chunkId}/type${q}`
    case 'type': return `/memory/${memoryId}/type/${chunkId}${q}`
    case 'letters': return `/memory/${memoryId}/letters/${chunkId}${q}`
  }
}

export interface Candidate {
  memoryId: string
  chunkId: string
  /** Position for tie-breaking: recent memories first, then chunk order. */
  order: number
  /** Has any verse of this chunk been reviewed yet? */
  learned: boolean
  /** Earliest due time (ms) among reviewed verses, or null if never reviewed. */
  dueAt: number | null
  mastery: number
}

export type Reason = 'due' | 'new' | 'practice'

/** What to do next: overdue reviews first, then new chunks in order, then the weakest chunk. */
export function pickTarget(candidates: Candidate[], nowMs: number): { candidate: Candidate; reason: Reason } | null {
  if (!candidates.length) return null
  const due = candidates
    .filter((c) => c.learned && c.dueAt !== null && c.dueAt <= nowMs)
    .sort((a, b) => a.dueAt! - b.dueAt! || a.order - b.order)
  if (due.length) return { candidate: due[0], reason: 'due' }
  const fresh = candidates.filter((c) => !c.learned).sort((a, b) => a.order - b.order)
  if (fresh.length) return { candidate: fresh[0], reason: 'new' }
  const weakest = [...candidates].sort((a, b) => a.mastery - b.mastery || a.order - b.order)
  return { candidate: weakest[0], reason: 'practice' }
}
