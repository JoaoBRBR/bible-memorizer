import type { Chunk, Segment } from './db'
import { isScorable } from './fade'

export interface WordToken {
  /** The word as written, with its punctuation. */
  text: string
  /** Position among the words games work with (punctuation-only tokens have none): the key for emojis and marks. */
  index: number | null
}

/** Split a verse into the words you see, numbering the ones that count. */
export function wordTokens(text: string): WordToken[] {
  let n = 0
  return text.split(/\s+/).filter(Boolean).map((w) => ({ text: w, index: isScorable(w) ? n++ : null }))
}

/** The emoji on word `index` of a verse, if any. */
export const emojiAt = (seg: Pick<Segment, 'emojis'>, index: number | null): string | undefined =>
  index === null ? undefined : seg.emojis?.[index]

export const hasEmojis = (seg: Pick<Segment, 'emojis'>) => Object.keys(seg.emojis ?? {}).length > 0

/** Put an emoji on a word, or take it off (emoji undefined). Other verses are untouched. */
export function setWordEmoji(chunks: Chunk[], segmentId: string, index: number, emoji: string | undefined): Chunk[] {
  return chunks.map((c) => ({
    ...c,
    segments: c.segments.map((s) => {
      if (s.id !== segmentId) return s
      const next = { ...(s.emojis ?? {}) }
      if (emoji) next[index] = emoji
      else delete next[index]
      const { emojis: _old, ...rest } = s
      return Object.keys(next).length ? { ...rest, emojis: next } : rest
    }),
  }))
}
