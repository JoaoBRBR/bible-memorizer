import type { Tier } from './srs'

export type GameKind = 'order' | 'fade-letters' | 'fade-type' | 'type' | 'letters' | 'recite' | 'cards' | 'blur' | 'versorder' | 'choose' | 'next'

/** One way of practising at a given difficulty. */
export interface Variant { game: GameKind; level: number; label: string; emoji: string }

/**
 * Difficulty bands, from easiest to hardest. Each band offers several games of similar difficulty,
 * and the coach rotates through them so a chunk is never practised the same way twice in a row.
 * The coach walks a chunk up (or back down) the bands as your results improve (or slip).
 */
export const BANDS: Variant[][] = [
  [ // warm-up: recognise and recite
    { game: 'order', level: 0, label: 'Word order · a few gaps', emoji: '🔀' },
    { game: 'letters', level: 0, label: 'First letters · tap to peek', emoji: '🔤' },
    { game: 'fade-letters', level: 0, label: 'Practice · first letters', emoji: '✍️' },
    { game: 'choose', level: 0, label: 'Pick the word · a few gaps', emoji: '🎯' },
  ],
  [
    { game: 'order', level: 1, label: 'Word order · 8 gaps', emoji: '🔀' },
    { game: 'fade-letters', level: 1, label: 'Practice · first letters', emoji: '✍️' },
    { game: 'fade-type', level: 0, label: 'Practice · type the words', emoji: '⌨️' },
    { game: 'versorder', level: 0, label: 'Verse order', emoji: '↕️' },
    { game: 'choose', level: 1, label: 'Pick the word · 8 gaps', emoji: '🎯' },
  ],
  [
    { game: 'order', level: 2, label: 'Word order · half the verse', emoji: '🔀' },
    { game: 'fade-letters', level: 2, label: 'Practice · first letters', emoji: '✍️' },
    { game: 'fade-type', level: 1, label: 'Practice · type the words', emoji: '⌨️' },
    { game: 'blur', level: 0, label: 'Blur · fade the words away', emoji: '🌫️' },
    { game: 'choose', level: 2, label: 'Pick the word · half the verse', emoji: '🎯' },
    { game: 'next', level: 0, label: 'What comes next · pick it', emoji: '➡️' },
  ],
  [
    { game: 'order', level: 3, label: 'Word order · most of the verse', emoji: '🔀' },
    { game: 'fade-letters', level: 3, label: 'Practice · first letters', emoji: '✍️' },
    { game: 'fade-type', level: 2, label: 'Practice · type the words', emoji: '⌨️' },
    { game: 'recite', level: 0, label: 'Recite · from the first words', emoji: '🗣️' },
    { game: 'choose', level: 3, label: 'Pick the word · most of the verse', emoji: '🎯' },
    { game: 'next', level: 1, label: 'What comes next · first letters', emoji: '➡️' },
  ],
  [
    { game: 'order', level: 4, label: 'Word order · whole verses', emoji: '🔀' },
    { game: 'fade-letters', level: 4, label: 'Practice · first letters', emoji: '✍️' },
    { game: 'fade-type', level: 3, label: 'Practice · type the words', emoji: '⌨️' },
    { game: 'cards', level: 0, label: 'Card by card · say it', emoji: '🃏' },
    { game: 'choose', level: 4, label: 'Pick the word · whole verses', emoji: '🎯' },
    { game: 'next', level: 2, label: 'What comes next · type it', emoji: '➡️' },
  ],
  [
    { game: 'order', level: 5, label: 'Word order · with extra words', emoji: '🔀' },
    { game: 'fade-letters', level: 5, label: 'Practice · nothing shown', emoji: '✍️' },
    { game: 'fade-type', level: 4, label: 'Practice · type the words', emoji: '⌨️' },
    { game: 'recite', level: 1, label: 'Recite · from the first word', emoji: '🗣️' },
    { game: 'next', level: 3, label: 'What comes next · say it', emoji: '➡️' },
  ],
  [ // from memory
    { game: 'fade-type', level: 5, label: 'Practice · type from memory', emoji: '⌨️' },
    { game: 'type', level: 0, label: 'Type it · free recall', emoji: '📝' },
    { game: 'fade-letters', level: 5, label: 'Practice · first letters from memory', emoji: '✍️' },
    { game: 'recite', level: 2, label: 'Recite · from the reference', emoji: '🗣️' },
    { game: 'cards', level: 0, label: 'Card by card · say it', emoji: '🃏' },
    { game: 'next', level: 3, label: 'What comes next · say it', emoji: '➡️' },
  ],
]
export const MAX_STAGE = BANDS.length - 1

const clampStage = (stage: number) => Math.min(Math.max(Math.trunc(stage) || 0, 0), MAX_STAGE)

/** The game to play in a band. `plays` (how often this chunk was coached) rotates through the options. */
export function variantFor(stage: number, plays: number): Variant {
  const band = BANDS[clampStage(stage)]
  return band[Math.max(0, Math.trunc(plays) || 0) % band.length]
}

/** How demanding a game is when played freely (outside the coach). */
export function tierOf(game: GameKind, level: number): Tier {
  switch (game) {
    case 'order': return 1
    case 'letters': return 2
    case 'recite': return 3 // free recall, but you grade yourself
    case 'cards': return 3
    case 'blur': return 2 // the words fade, but some are always visible until the last step
    case 'versorder': return 1 // recognition
    case 'choose': return 1 // recognition: pick from a few words
    case 'next': return level <= 0 ? 1 : level === 1 ? 2 : 3 // pick, then first letters, then type or say it
    case 'type': return 3
    case 'fade-letters':
    case 'fade-type': return level >= 4 ? 3 : 2
  }
}

/**
 * A chunk counts as learned well enough to unlock the next one once the coach has taken it through
 * the first five bands (stage 5 = it passed whole verses with 80% of the letters hidden).
 */
export const CLEAR_STAGE = 5
export const isCleared = (stage: number, cleared?: boolean) => !!cleared || stage >= CLEAR_STAGE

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

/** Route for a band + rotation. `coach=1` makes the game report back to the coach and show "Continue". */
export function stageUrl(memoryId: string, chunkId: string, stage: number, plays = 0): string {
  const st = clampStage(stage)
  const v = variantFor(st, plays)
  const q = `?coach=1&stage=${st}&level=${v.level}`
  switch (v.game) {
    case 'order': return `/memory/${memoryId}/order/${chunkId}${q}`
    case 'fade-letters': return `/memory/${memoryId}/fade/${chunkId}/letters${q}`
    case 'fade-type': return `/memory/${memoryId}/fade/${chunkId}/type${q}`
    case 'type': return `/memory/${memoryId}/type/${chunkId}${q}`
    case 'letters': return `/memory/${memoryId}/letters/${chunkId}${q}`
    case 'recite': return `/memory/${memoryId}/recite/${chunkId}${q}`
    case 'cards': return `/memory/${memoryId}/cards/${chunkId}${q}`
    case 'blur': return `/memory/${memoryId}/blur/${chunkId}${q}`
    case 'versorder': return `/memory/${memoryId}/verses/${chunkId}${q}`
    case 'choose': return `/memory/${memoryId}/choose/${chunkId}${q}`
    case 'next': return `/memory/${memoryId}/next/${chunkId}${q}`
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
  /** Waiting for the previous chunk: not playable by the coach yet. */
  locked?: boolean
}

export type Reason = 'due' | 'new' | 'practice'

/** What to do next: overdue reviews first, then new chunks in order, then the weakest chunk. Locked chunks are skipped. */
export function pickTarget(candidates: Candidate[], nowMs: number): { candidate: Candidate; reason: Reason } | null {
  candidates = candidates.filter((c) => !c.locked)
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
