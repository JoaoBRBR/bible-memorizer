import type { Chunk, Memory } from './db'

/** Pseudo chunk id meaning "the whole memory, in order". Games accept it wherever they accept a chunk. */
export const ALL_CHUNK = 'all'

export const wholeMemory = (memory: Memory): Chunk => ({
  id: ALL_CHUNK, title: memory.title, segments: memory.chunks.flatMap((c) => c.segments),
})

/** The chunk a game was asked to play: a real one, or the whole memory for `all`. */
export function chunkOf(memory: Memory | null | undefined, chunkId: string): Chunk | undefined {
  if (!memory) return undefined
  return chunkId === ALL_CHUNK ? wholeMemory(memory) : memory.chunks.find((c) => c.id === chunkId)
}
