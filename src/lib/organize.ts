import { db, newId, type Chunk, type Segment } from './db'

/** "Matthew 5:3–12", "Matthew 5:3", or "Matthew 5:30–6:4". */
export function rangeLabel(bookName: string, segs: Pick<Segment, 'chapter' | 'verse'>[]): string {
  if (!segs.length) return bookName
  const a = segs[0]
  const b = segs[segs.length - 1]
  if (a.chapter === b.chapter && a.verse === b.verse) return `${bookName} ${a.chapter}:${a.verse}`
  if (a.chapter === b.chapter) return `${bookName} ${a.chapter}:${a.verse}–${b.verse}`
  return `${bookName} ${a.chapter}:${a.verse}–${b.chapter}:${b.verse}`
}

/** Was this title generated from the passage (like "Matthew 5:3–12") rather than written by the user? */
export function isAutoTitle(bookName: string, title: string): boolean {
  return title.startsWith(`${bookName} `) && /^[\d:–,\s-]+$/.test(title.slice(bookName.length + 1))
}

/** Keep the user's own title; refresh generated ones after the verses change. */
const retitle = (bookName: string, oldTitle: string, oldSegs: Segment[], segs: Segment[]) =>
  isAutoTitle(bookName, oldTitle) || oldTitle === rangeLabel(bookName, oldSegs) ? rangeLabel(bookName, segs) : oldTitle

/** Cut a chunk in two before verse number `at` (1..length-1). The first part keeps the chunk's identity. */
export function splitChunk(chunks: Chunk[], chunkId: string, at: number, bookName: string, makeId: () => string = newId): Chunk[] {
  return chunks.flatMap((c) => {
    if (c.id !== chunkId || at < 1 || at >= c.segments.length) return [c]
    const head = c.segments.slice(0, at)
    const tail = c.segments.slice(at)
    return [
      { ...c, title: retitle(bookName, c.title, c.segments, head), segments: head },
      { id: makeId(), title: rangeLabel(bookName, tail), segments: tail },
    ]
  })
}

/** Merge a chunk into the one before it. The earlier chunk keeps its name and icon. */
export function joinWithPrevious(chunks: Chunk[], chunkId: string, bookName: string): Chunk[] {
  const i = chunks.findIndex((c) => c.id === chunkId)
  if (i <= 0) return chunks
  const prev = chunks[i - 1]
  const merged = [...prev.segments, ...chunks[i].segments]
  return [...chunks.slice(0, i - 1), { ...prev, title: retitle(bookName, prev.title, prev.segments, merged), segments: merged }, ...chunks.slice(i + 1)]
}

export const setChunkMeta = (chunks: Chunk[], chunkId: string, meta: { title?: string; icon?: string | undefined }): Chunk[] =>
  chunks.map((c) => (c.id === chunkId ? { ...c, ...meta } : c))

/**
 * Ids of verses that start over: their words changed, or they now sit in a different chunk.
 * Renaming a chunk or changing its icon never resets anything.
 */
export function versesToReset(before: Chunk[], after: Chunk[]): string[] {
  const old = new Map<string, { chunkId: string; text: string }>()
  for (const c of before) for (const s of c.segments) old.set(s.id, { chunkId: c.id, text: s.text })
  return after.flatMap((c) => c.segments.filter((s) => {
    const o = old.get(s.id)
    return o !== undefined && (o.text !== s.text || o.chunkId !== c.id)
  }).map((s) => s.id))
}

/** Save the reorganised chunks, restarting only the verses `versesToReset` names. Returns how many restarted. */
export async function commitChunks(memoryId: string, after: Chunk[]): Promise<number> {
  return db.transaction('rw', [db.memories, db.cards, db.coach, db.progress, db.marks], async () => {
    const memory = await db.memories.get(memoryId)
    if (!memory) return 0
    const reset = versesToReset(memory.chunks, after)
    await db.memories.put({ ...memory, chunks: after, updatedAt: Date.now() })
    await db.cards.bulkDelete(reset)
    await db.marks.bulkDelete(reset) // marked word positions belong to the old text
    const kept = new Set(after.map((c) => c.id))
    const gone = memory.chunks.map((c) => c.id).filter((id) => !kept.has(id))
    for (const id of gone) {
      await db.coach.delete(id)
      await db.progress.where('memoryId').equals(memoryId).filter((p) => p.chunkId === id).delete()
    }
    return reset.length
  })
}
