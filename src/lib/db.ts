import Dexie, { type Table } from 'dexie'
import type { Card } from 'ts-fsrs'
import { cleanTranslationName } from './names'

export interface Segment {
  id: string
  kind: 'bible'
  bookId: string
  chapter: number
  verse: number
  text: string // current text (may be edited or taken from another translation)
  original: string // text as it came from the memory's translation, to detect/revert edits
  /** Name of the translation the current text was taken from, when it was swapped (collage). */
  source?: string
  /** Emoji on words, keyed by the word's position among the verse's words (see wordTokens). */
  emojis?: Record<number, string>
}
export interface Chunk { id: string; title: string; icon?: string; segments: Segment[] }
export interface Memory {
  id: string
  /** Set when the memory came from the ideas list. */
  suggestionId?: string
  title: string
  translationId: string
  translationName: string
  bookId: string
  bookName: string
  createdAt: number
  updatedAt: number
  chunks: Chunk[]
}

export interface Attempt {
  id: string
  memoryId: string
  chunkId: string
  game: 'type' | 'letters' | 'fade-type' | 'fade-letters' | 'order' | 'recite' | 'chunks' | 'cards' | 'blur' | 'versorder' | 'exam' | 'choose' | 'next' | 'weak'
  accuracy: number // 0..1
  wpm: number
  durationMs: number
  hinted: boolean
  /** Words (or gaps, in word order) played: with durationMs it gives the speed. */
  words?: number
  /** Segments (verses) that needed hints or mistakes: candidates for earlier review. */
  weakSegments?: string[]
  at: number
}

/** FSRS state of one verse (segment). */
export interface CardRecord {
  id: string // segment id
  memoryId: string
  chunkId: string
  card: Card
  due: number // card.due in ms, for indexing
  updatedAt: number
}

/** Where the coach is on the ladder for one chunk. */
export interface CoachState {
  id: string // chunk id
  memoryId: string
  stage: number
  /** How many coached games this chunk has had; rotates the game variant. */
  plays?: number
  /** Set once the chunk reached CLEAR_STAGE, so the next chunk stays unlocked for good. */
  cleared?: boolean
  updatedAt: number
}

/** Fading-practice level for one chunk and variant. */
export interface ChunkProgress {
  id: string // "<chunkId>:<variant>"
  memoryId: string
  chunkId: string
  variant: 'type' | 'letters' | 'order' | 'choose' | 'next'
  level: number
  runs: number
  updatedAt: number
}

/** Words of a verse the user marked as "I missed these". Games give them extra attention. */
export interface MarkRecord {
  id: string // segment id
  memoryId: string
  /** `i` indexes the verse's words (punctuation-only tokens skipped); `ok` counts perfect rounds since. */
  words: { i: number; ok: number }[]
  updatedAt: number
}

/**
 * A day on which the daily goal was reached. The goal that applied is kept, so changing the goal later
 * does not rewrite old days. Ids starting with "__" are bookkeeping, not days.
 */
export interface GoalDay {
  id: string // "YYYY-MM-DD", local time
  goal: number
  count: number
  at: number
  /** Worked out afterwards from old games, with the goal at the time of the update. */
  backfilled?: boolean
}

/** One go at the final test of a memory. */
export interface ExamResult {
  id: string
  memoryId: string
  at: number
  mode: 'full' | 'letters'
  /** Verses asked by reference. */
  spotScore: number
  /** The whole memory, chunk by chunk from the titles. */
  runScore: number
  score: number
  passed: boolean
}

/** A Bible text the user added on this device. Never part of the backup or the public site. */
export interface UserBible {
  id: string
  name: string
  lang: string
  license: string
  books: { id: string; name: string; chapters: string[][] }[]
}

class MemorizerDB extends Dexie {
  memories!: Table<Memory, string>
  attempts!: Table<Attempt, string>
  progress!: Table<ChunkProgress, string>
  cards!: Table<CardRecord, string>
  coach!: Table<CoachState, string>
  marks!: Table<MarkRecord, string>
  userBibles!: Table<UserBible, string>
  exams!: Table<ExamResult, string>
  goalDays!: Table<GoalDay, string>
  constructor() {
    super('memorizer')
    this.version(1).stores({ memories: 'id, updatedAt' })
    this.version(2).stores({ memories: 'id, updatedAt', attempts: 'id, memoryId, chunkId, at' })
    this.version(3).stores({ memories: 'id, updatedAt', attempts: 'id, memoryId, chunkId, at', progress: 'id, memoryId' })
    this.version(4).stores({
      memories: 'id, updatedAt', attempts: 'id, memoryId, chunkId, at', progress: 'id, memoryId',
      cards: 'id, memoryId, chunkId, due', coach: 'id, memoryId',
    })
    this.version(5).stores({
      memories: 'id, updatedAt', attempts: 'id, memoryId, chunkId, at', progress: 'id, memoryId',
      cards: 'id, memoryId, chunkId, due', coach: 'id, memoryId', marks: 'id, memoryId',
    })
    this.version(6).stores({
      memories: 'id, updatedAt', attempts: 'id, memoryId, chunkId, at', progress: 'id, memoryId',
      cards: 'id, memoryId, chunkId, due', coach: 'id, memoryId', marks: 'id, memoryId', userBibles: 'id',
    })
    this.version(7).stores({
      memories: 'id, updatedAt', attempts: 'id, memoryId, chunkId, at', progress: 'id, memoryId',
      cards: 'id, memoryId, chunkId, due', coach: 'id, memoryId', marks: 'id, memoryId', userBibles: 'id',
      exams: 'id, memoryId, at',
    })
    // Memories saved earlier remember the translation's old display name.
    this.version(8).stores({}).upgrade((tx) =>
      tx.table('memories').toCollection().modify((m: Memory) => { m.translationName = cleanTranslationName(m.translationName) }),
    )
    this.version(9).stores({ goalDays: 'id' })
  }
}
export const db = new MemorizerDB()

export const newId = () => crypto.randomUUID()
export const refLabel = (m: Pick<Memory, 'bookName'>, s: Pick<Segment, 'chapter' | 'verse'>) =>
  `${m.bookName} ${s.chapter}:${s.verse}`
