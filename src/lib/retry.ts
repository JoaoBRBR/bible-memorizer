import type { Chunk } from './db'
import type { SegmentScore } from './segments'

/** A verse scoring below this in a game is offered for a quick retry. */
export const WEAK_BELOW = 0.8

export const weakIds = (segments: SegmentScore[]): string[] =>
  segments.filter((s) => s.score < WEAK_BELOW).map((s) => s.segId)

/** Same game, same level, but only the missed verses. A retry records nothing: it is just more practice. */
export function retryUrl(pathname: string, level: number, ids: string[]): string {
  return `${pathname}?retry=1&level=${level}&only=${ids.map(encodeURIComponent).join(',')}`
}

/** The chunk limited to the verses in `only` (in their original order). Unknown ids are ignored. */
export function restrictChunk(chunk: Chunk, only: string[] | null): Chunk {
  if (!only?.length) return chunk
  const keep = new Set(only)
  const segments = chunk.segments.filter((s) => keep.has(s.id))
  return segments.length ? { ...chunk, segments } : chunk
}
