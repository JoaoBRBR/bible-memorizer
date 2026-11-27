import type { Chunk } from './db'

/** The chunk-order game appears for memories with more chunks than this. */
export const CHUNK_ORDER_MIN = 5
/** At most this many chunks are ordered in one round (a window of consecutive ones). */
export const CHUNK_ORDER_WINDOW = 8

export const hasChunkOrder = (chunks: Chunk[]) => chunks.length > CHUNK_ORDER_MIN

/** A run of consecutive chunks (up to `size`) starting somewhere random. */
export function pickWindow<T>(items: T[], size = CHUNK_ORDER_WINDOW, rng: () => number = Math.random): T[] {
  if (items.length <= size) return items
  const start = Math.floor(rng() * (items.length - size + 1))
  return items.slice(start, start + size)
}

/** Right chunk in each slot? `placed` holds chunk ids by slot (undefined = empty). */
export const markSlots = (expected: string[], placed: (string | undefined)[]): (boolean | null)[] =>
  expected.map((id, i) => (placed[i] === undefined ? null : placed[i] === id))
