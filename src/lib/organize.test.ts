import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, type Chunk, type Memory } from './db'
import { editSegmentIn } from './edit'
import { recordPlay } from './learning'
import { commitChunks, isAutoTitle, joinWithPrevious, rangeLabel, setChunkMeta, splitChunk, versesToReset } from './organize'

const seg = (id: string, verse: number, chapter = 5) => ({ id, kind: 'bible' as const, bookId: 'MAT', chapter, verse, text: `verse ${verse}`, original: `verse ${verse}` })
const chunks = (): Chunk[] => [
  { id: 'c1', title: 'Matthew 5:1–3', icon: '🌱', segments: [seg('s1', 1), seg('s2', 2), seg('s3', 3)] },
  { id: 'c2', title: 'My name', segments: [seg('s4', 4), seg('s5', 5)] },
]
const memory = (): Memory => ({ id: 'm1', title: 'T', translationId: 'x', translationName: 'X', bookId: 'MAT', bookName: 'Matthew', createdAt: 0, updatedAt: 1, chunks: chunks() })

describe('labels', () => {
  it('formats ranges', () => {
    expect(rangeLabel('Matthew', [seg('a', 3)])).toBe('Matthew 5:3')
    expect(rangeLabel('Matthew', [seg('a', 3), seg('b', 12)])).toBe('Matthew 5:3–12')
    expect(rangeLabel('Matthew', [seg('a', 30), seg('b', 4, 6)])).toBe('Matthew 5:30–6:4')
  })
  it('tells generated titles from written ones', () => {
    expect(isAutoTitle('Matthew', 'Matthew 5:3–12')).toBe(true)
    expect(isAutoTitle('Matthew', 'Matthew 5–7')).toBe(true)
    expect(isAutoTitle('Matthew', 'The Beatitudes')).toBe(false)
    expect(isAutoTitle('Matthew', 'Matthew said so')).toBe(false)
  })
})

describe('reorganising', () => {
  it('split keeps the first part’s identity and refreshes generated titles only', () => {
    const out = splitChunk(chunks(), 'c1', 1, 'Matthew', () => 'new')
    expect(out.map((c) => c.id)).toEqual(['c1', 'new', 'c2'])
    expect(out[0]).toMatchObject({ title: 'Matthew 5:1', icon: '🌱' })
    expect(out[1].title).toBe('Matthew 5:2–3')
    const named = splitChunk(chunks(), 'c2', 1, 'Matthew', () => 'new')
    expect(named[1].title).toBe('My name')
  })
  it('split ignores impossible positions', () => {
    expect(splitChunk(chunks(), 'c1', 0, 'Matthew')).toEqual(chunks())
    expect(splitChunk(chunks(), 'c1', 3, 'Matthew')).toEqual(chunks())
  })
  it('join merges into the previous chunk, keeping its icon and a written title', () => {
    const out = joinWithPrevious(chunks(), 'c2', 'Matthew')
    expect(out).toHaveLength(1)
    expect(out[0].segments.map((s) => s.id)).toEqual(['s1', 's2', 's3', 's4', 's5'])
    expect(out[0]).toMatchObject({ id: 'c1', icon: '🌱', title: 'Matthew 5:1–5' })
    expect(joinWithPrevious(chunks(), 'c1', 'Matthew')).toEqual(chunks())
  })
})

describe('what restarts', () => {
  it('renaming and icons restart nothing', () => {
    const after = setChunkMeta(setChunkMeta(chunks(), 'c1', { title: 'New' }), 'c2', { icon: '🔥' })
    expect(versesToReset(chunks(), after)).toEqual([])
  })
  it('changed words restart that verse only', () => {
    expect(versesToReset(chunks(), editSegmentIn(chunks(), 's2', { text: 'changed' }))).toEqual(['s2'])
  })
  it('verses that end up in another chunk restart; the ones that stay do not', () => {
    expect(versesToReset(chunks(), splitChunk(chunks(), 'c1', 1, 'Matthew', () => 'new'))).toEqual(['s2', 's3'])
    expect(versesToReset(chunks(), joinWithPrevious(chunks(), 'c2', 'Matthew'))).toEqual(['s4', 's5'])
  })
})

describe('commitChunks', () => {
  beforeEach(async () => {
    await Promise.all([db.memories.clear(), db.cards.clear(), db.coach.clear(), db.progress.clear()])
    await db.memories.add(memory())
    for (const [chunkId, ids] of [['c1', ['s1', 's2', 's3']], ['c2', ['s4', 's5']]] as const) {
      await recordPlay({ memoryId: 'm1', chunkId, game: 'order', level: 0, score: 1, segments: ids.map((segId) => ({ segId, score: 1 })) }, { stage: 0 })
    }
  })

  it('saves names and icons without touching progress', async () => {
    expect(await commitChunks('m1', setChunkMeta(chunks(), 'c1', { title: 'Renamed' }))).toBe(0)
    expect(await db.cards.count()).toBe(5)
    expect((await db.memories.get('m1'))?.chunks[0].title).toBe('Renamed')
  })
  it('a split restarts only the verses that moved', async () => {
    expect(await commitChunks('m1', splitChunk(chunks(), 'c1', 1, 'Matthew', () => 'new'))).toBe(2)
    expect((await db.cards.toArray()).map((c) => c.id).sort()).toEqual(['s1', 's4', 's5'])
    expect(await db.coach.get('c1')).toBeDefined()
  })
  it('a join drops the removed chunk’s coach state', async () => {
    await commitChunks('m1', joinWithPrevious(chunks(), 'c2', 'Matthew'))
    expect(await db.coach.get('c2')).toBeUndefined()
    expect(await db.coach.get('c1')).toBeDefined()
    expect((await db.cards.toArray()).map((c) => c.id).sort()).toEqual(['s1', 's2', 's3'])
  })
  it('edited words restart that verse', async () => {
    expect(await commitChunks('m1', editSegmentIn(chunks(), 's5', { text: 'new words' }))).toBe(1)
    expect(await db.cards.get('s5')).toBeUndefined()
    expect(await db.cards.get('s4')).toBeDefined()
  })
})
