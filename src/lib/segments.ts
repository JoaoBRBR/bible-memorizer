import type { Segment } from './db'
import { tokenize, type Op } from './typing'

export interface SegmentScore { segId: string; score: number }

/** Same score for every verse (for games that only measure a whole chunk). */
export const uniformScores = (segments: Pick<Segment, 'id'>[], score: number): SegmentScore[] =>
  segments.map((s) => ({ segId: s.id, score }))

/**
 * Split a typing result back into per-verse scores. The typed text was scored against the verses
 * joined together, so walk the expected words in order and credit each verse for its own words.
 */
export function segmentScoresFromOps(ops: Op[], segments: Pick<Segment, 'id' | 'text'>[]): SegmentScore[] {
  const counts = segments.map((s) => tokenize(s.text).length)
  const credit = segments.map(() => 0)
  let seg = 0
  let used = 0
  for (const op of ops) {
    if (op.expected === undefined) continue // extra words belong to no verse
    while (seg < segments.length - 1 && used >= counts[seg]) { seg++; used = 0 }
    if (op.kind === 'correct') credit[seg] += 1
    else if (op.kind === 'close') credit[seg] += 0.5
    used++
  }
  return segments.map((s, i) => ({ segId: s.id, score: counts[i] ? credit[i] / counts[i] : 0 }))
}
