import type { Chunk, Segment } from './db'

/** A verse is "edited" when its text differs from the translation the memory was made from. */
export const isEdited = (s: Pick<Segment, 'text' | 'original'>) => s.text !== s.original

export interface SegmentEdit {
  text: string
  /** Translation name when the text was taken from another translation; undefined for a hand edit. */
  source?: string
}

/** Apply an edit to one verse (pure). Returns the same array when nothing changes. */
export function editSegmentIn(chunks: Chunk[], segmentId: string, edit: SegmentEdit): Chunk[] {
  const text = edit.text.trim()
  if (text === '') return chunks
  let changed = false
  const next = chunks.map((c) => ({
    ...c,
    segments: c.segments.map((s) => {
      if (s.id !== segmentId) return s
      const updated: Segment = { ...s, text, source: text === s.original ? undefined : edit.source }
      // Emojis are tied to word positions: new words mean they no longer fit.
      if (text !== s.text) delete updated.emojis
      if (updated.text === s.text && updated.source === s.source) return s
      changed = true
      return updated
    }),
  }))
  return changed ? next : chunks
}

/** Put a verse back to the translation's own text. */
export function revertSegmentIn(chunks: Chunk[], segmentId: string): Chunk[] {
  const seg = chunks.flatMap((c) => c.segments).find((s) => s.id === segmentId)
  return seg ? editSegmentIn(chunks, segmentId, { text: seg.original }) : chunks
}
