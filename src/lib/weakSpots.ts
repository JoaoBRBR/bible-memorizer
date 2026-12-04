import { useLiveQuery } from 'dexie-react-hooks'
import type { Attempt, CardRecord, MarkRecord, Memory, Segment } from './db'
import { db } from './db'
import { retrievability } from './srs'

/** A verse is a weak spot when this score reaches the threshold. */
export const WEAK_THRESHOLD = 0.3
export const SESSION_SIZE = 10
/** Games in the last two weeks in which a verse needed help count against it. */
export const RECENT_DAYS = 14

export interface WeakVerse {
  seg: Segment
  memoryId: string
  chunkId: string
  memoryTitle: string
  bookName: string
  weakness: number
}

/**
 * How weak a verse is: the chance you have forgotten it, plus penalties for lapses (forgotten for real),
 * for needing help in a recent game, and for words you marked as missed. Never-played verses are not weak:
 * they are new.
 */
export function weakness(card: CardRecord | undefined, flaggedRecently: boolean, marked: boolean, now: Date): number {
  const forgotten = card ? 1 - retrievability(card.card, now) : 0
  const lapses = card ? Math.min(0.3, 0.1 * card.card.lapses) : 0
  return forgotten + lapses + (flaggedRecently ? 0.35 : 0) + (marked ? 0.25 : 0)
}

export function findWeakSpots(input: {
  memories: Memory[]
  cards: CardRecord[]
  attempts: Attempt[]
  marks: MarkRecord[]
  now?: Date
  limit?: number
  threshold?: number
}): WeakVerse[] {
  const now = input.now ?? new Date()
  const since = now.getTime() - RECENT_DAYS * 86_400_000
  const cardBySeg = new Map(input.cards.map((c) => [c.id, c]))
  const flagged = new Set(input.attempts.filter((a) => a.at >= since).flatMap((a) => a.weakSegments ?? []))
  const marked = new Set(input.marks.filter((m) => m.words.length > 0).map((m) => m.id))
  const out: WeakVerse[] = []
  for (const m of input.memories) {
    for (const c of m.chunks) {
      for (const seg of c.segments) {
        const card = cardBySeg.get(seg.id)
        if (!card && !flagged.has(seg.id)) continue // never played and not flagged: new, not weak
        const w = weakness(card, flagged.has(seg.id), marked.has(seg.id), now)
        if (w >= (input.threshold ?? WEAK_THRESHOLD)) out.push({ seg, memoryId: m.id, chunkId: c.id, memoryTitle: m.title, bookName: m.bookName, weakness: w })
      }
    }
  }
  return out.sort((a, b) => b.weakness - a.weakness).slice(0, input.limit ?? SESSION_SIZE)
}

/** The weakest verses across all memories, live. `undefined` while loading. */
export const useWeakSpots = (limit = SESSION_SIZE) =>
  useLiveQuery(async () => {
    const [memories, cards, marks] = await Promise.all([db.memories.toArray(), db.cards.toArray(), db.marks.toArray()])
    const attempts = await db.attempts.where('at').aboveOrEqual(Date.now() - RECENT_DAYS * 86_400_000).toArray()
    return findWeakSpots({ memories, cards, attempts, marks, limit })
  }, [limit])
