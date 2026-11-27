import Dexie, { type Table } from 'dexie'

export interface Segment {
  id: string
  kind: 'bible'
  bookId: string
  chapter: number
  verse: number
  text: string // current text (editable later: collages)
  original: string // text as it came from the translation, to detect/revert edits
}
export interface Chunk { id: string; title: string; segments: Segment[] }
export interface Memory {
  id: string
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
  game: 'type' | 'letters' | 'fade-type' | 'fade-letters' | 'order'
  accuracy: number // 0..1
  wpm: number
  durationMs: number
  hinted: boolean
  /** Segments (verses) that needed hints or mistakes: candidates for earlier review. */
  weakSegments?: string[]
  at: number
}

/** Fading-practice level for one chunk and variant. */
export interface ChunkProgress {
  id: string // "<chunkId>:<variant>"
  memoryId: string
  chunkId: string
  variant: 'type' | 'letters' | 'order'
  level: number
  runs: number
  updatedAt: number
}

class MemorizerDB extends Dexie {
  memories!: Table<Memory, string>
  attempts!: Table<Attempt, string>
  progress!: Table<ChunkProgress, string>
  constructor() {
    super('memorizer')
    this.version(1).stores({ memories: 'id, updatedAt' })
    this.version(2).stores({ memories: 'id, updatedAt', attempts: 'id, memoryId, chunkId, at' })
    this.version(3).stores({ memories: 'id, updatedAt', attempts: 'id, memoryId, chunkId, at', progress: 'id, memoryId' })
  }
}
export const db = new MemorizerDB()

export const newId = () => crypto.randomUUID()
export const refLabel = (m: Pick<Memory, 'bookName'>, s: Pick<Segment, 'chapter' | 'verse'>) =>
  `${m.bookName} ${s.chapter}:${s.verse}`
