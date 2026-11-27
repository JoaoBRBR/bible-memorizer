import { db, type Memory, type Segment } from './db'

/** A verse is "edited" when its text differs from the translation the memory was made from. */
export const isEdited = (s: Pick<Segment, 'text' | 'original'>) => s.text !== s.original

export interface SegmentEdit {
  text: string
  /** Translation name when the text was taken from another translation; undefined for a hand edit. */
  source?: string
}

/** Apply an edit to one verse (pure). Returns the same memory object when nothing changes. */
export function withSegmentEdit(memory: Memory, segmentId: string, edit: SegmentEdit): Memory {
  const text = edit.text.trim()
  const source = text === '' ? undefined : edit.source
  let changed = false
  const chunks = memory.chunks.map((c) => ({
    ...c,
    segments: c.segments.map((s) => {
      if (s.id !== segmentId) return s
      const next: Segment = { ...s, text: text || s.text, source: text === s.original ? undefined : source }
      if (next.text === s.text && next.source === s.source) return s
      changed = true
      return next
    }),
  }))
  return changed ? { ...memory, chunks } : memory
}

/**
 * Save an edit. If the words changed, the verse is a different text now, so its review history
 * (the FSRS card) is dropped and it becomes new again. Returns true if the text changed.
 */
export async function saveSegmentEdit(memoryId: string, segmentId: string, edit: SegmentEdit): Promise<boolean> {
  return db.transaction('rw', [db.memories, db.cards], async () => {
    const memory = await db.memories.get(memoryId)
    if (!memory) return false
    const before = memory.chunks.flatMap((c) => c.segments).find((s) => s.id === segmentId)
    const next = withSegmentEdit(memory, segmentId, edit)
    if (next === memory) return false
    const after = next.chunks.flatMap((c) => c.segments).find((s) => s.id === segmentId)
    await db.memories.put({ ...next, updatedAt: Date.now() })
    const textChanged = before?.text !== after?.text
    if (textChanged) await db.cards.delete(segmentId)
    return textChanged
  })
}

/** Go back to the translation's own text. */
export async function revertSegment(memory: Memory, segmentId: string): Promise<boolean> {
  const seg = memory.chunks.flatMap((c) => c.segments).find((s) => s.id === segmentId)
  return seg ? saveSegmentEdit(memory.id, segmentId, { text: seg.original }) : false
}
