import type { Book, Translation } from './bible'
import type { ChunkVerse } from './chunking'
import { splitAt } from './chunking'
import { db, newId, type Chunk, type Memory, type Segment } from './db'
import { compareRefs, formatSelection, parseRef, type VerseRef } from './selection'

export interface DraftVerse extends ChunkVerse { bookId: string }

/** Turn a selection into ordered verses, flagging where the selection has gaps. */
export function selectionToVerses(book: Book, refs: VerseRef[]): DraftVerse[] {
  const offsets: number[] = []
  let total = 0
  for (const ch of book.chapters) { offsets.push(total); total += ch.length }
  const sorted = [...new Set(refs)].sort(compareRefs).map(parseRef)
  let prev = -2
  return sorted.flatMap(([chapter, verse]) => {
    const text = book.chapters[chapter - 1]?.[verse - 1]
    if (text === undefined) return []
    const idx = offsets[chapter - 1] + verse - 1
    const startsRun = idx !== prev + 1
    prev = idx
    return [{ bookId: book.id, chapter, verse, text, startsRun }]
  })
}

const toSegment = (v: DraftVerse): Segment => ({
  id: newId(), kind: 'bible', bookId: v.bookId, chapter: v.chapter, verse: v.verse, text: v.text, original: v.text,
})

/** Default chunk title: the passage reference, e.g. "Matthew 5:3–12". */
export function chunkLabel(book: Book, verses: DraftVerse[]): string {
  return formatSelection(book, verses.map((v) => `${v.chapter}:${v.verse}`))
}

export interface MemoryDraft {
  title: string
  t: Translation
  book: Book
  verses: DraftVerse[]
  breaks: number[]
  /** Custom chunk titles keyed by the index of the chunk's first verse. */
  titles: Record<number, string>
  /** Optional emoji per chunk, keyed like `titles`. */
  icons?: Record<number, string>
}

export async function saveMemory(d: MemoryDraft): Promise<string> {
  const now = Date.now()
  const starts = [0, ...[...new Set(d.breaks)].filter((b) => b > 0 && b < d.verses.length).sort((a, b) => a - b)]
  const chunks: Chunk[] = splitAt(d.verses, d.breaks).map((group, i) => ({
    id: newId(),
    title: d.titles[starts[i]]?.trim() || chunkLabel(d.book, group),
    icon: d.icons?.[starts[i]] || undefined,
    segments: group.map(toSegment),
  }))
  const memory: Memory = {
    id: newId(),
    title: d.title.trim() || formatSelection(d.book, d.verses.map((v) => `${v.chapter}:${v.verse}`)),
    translationId: d.t.id,
    translationName: d.t.name,
    bookId: d.book.id,
    bookName: d.book.name,
    createdAt: now,
    updatedAt: now,
    chunks,
  }
  await db.memories.add(memory)
  return memory.id
}
