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

class MemorizerDB extends Dexie {
  memories!: Table<Memory, string>
  constructor() {
    super('memorizer')
    this.version(1).stores({ memories: 'id, updatedAt' })
  }
}
export const db = new MemorizerDB()

export const newId = () => crypto.randomUUID()
export const refLabel = (m: Pick<Memory, 'bookName'>, s: Pick<Segment, 'chapter' | 'verse'>) =>
  `${m.bookName} ${s.chapter}:${s.verse}`
