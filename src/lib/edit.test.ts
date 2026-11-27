import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, type Memory } from './db'
import { isEdited, revertSegment, saveSegmentEdit, withSegmentEdit } from './edit'
import { recordPlay } from './learning'

const seg = (id: string, verse: number) => ({ id, kind: 'bible' as const, bookId: 'MAT', chapter: 5, verse, text: `verse ${verse}`, original: `verse ${verse}` })
const memory: Memory = {
  id: 'm1', title: 'T', translationId: 'x', translationName: 'X', bookId: 'MAT', bookName: 'Mat', createdAt: 0, updatedAt: 1,
  chunks: [{ id: 'c1', title: 'One', segments: [seg('s1', 1), seg('s2', 2)] }],
}
const find = async (id: string) => (await db.memories.get('m1'))!.chunks[0].segments.find((s) => s.id === id)!

beforeEach(async () => {
  await Promise.all([db.memories.clear(), db.cards.clear()])
  await db.memories.add(memory)
})

describe('withSegmentEdit', () => {
  it('changes only the chosen verse and keeps the original', () => {
    const m = withSegmentEdit(memory, 's1', { text: 'other words', source: 'ACF' })
    const [a, b] = m.chunks[0].segments
    expect(a).toMatchObject({ text: 'other words', original: 'verse 1', source: 'ACF' })
    expect(isEdited(a)).toBe(true)
    expect(b).toBe(memory.chunks[0].segments[1])
  })
  it('returns the same memory when nothing changes, and ignores blank text', () => {
    expect(withSegmentEdit(memory, 's1', { text: 'verse 1' })).toBe(memory)
    expect(withSegmentEdit(memory, 's1', { text: '   ' })).toBe(memory)
  })
  it('going back to the original text clears the edited state', () => {
    const edited = withSegmentEdit(memory, 's1', { text: 'x', source: 'ACF' })
    const back = withSegmentEdit(edited, 's1', { text: 'verse 1', source: 'ACF' })
    expect(isEdited(back.chunks[0].segments[0])).toBe(false)
    expect(back.chunks[0].segments[0].source).toBeUndefined()
  })
})

describe('saveSegmentEdit', () => {
  const learn = () => recordPlay({ memoryId: 'm1', chunkId: 'c1', game: 'order', level: 0, score: 1, segments: [{ segId: 's1', score: 1 }, { segId: 's2', score: 1 }] }, { stage: 0 })

  it('resets the progress of the edited verse only', async () => {
    await learn()
    expect(await db.cards.count()).toBe(2)
    expect(await saveSegmentEdit('m1', 's1', { text: 'new words' })).toBe(true)
    expect(await db.cards.get('s1')).toBeUndefined()
    expect(await db.cards.get('s2')).toBeDefined()
    expect((await find('s1')).text).toBe('new words')
  })
  it('keeps the progress when the words did not change', async () => {
    await learn()
    expect(await saveSegmentEdit('m1', 's1', { text: 'verse 1' })).toBe(false)
    expect(await db.cards.count()).toBe(2)
  })
  it('can be edited again and reverted, resetting progress each time', async () => {
    await saveSegmentEdit('m1', 's1', { text: 'first edit', source: 'ACF' })
    await learn()
    expect(await saveSegmentEdit('m1', 's1', { text: 'second edit' })).toBe(true)
    expect((await find('s1')).source).toBeUndefined()
    await learn()
    expect(await revertSegment((await db.memories.get('m1'))!, 's1')).toBe(true)
    expect(await db.cards.get('s1')).toBeUndefined()
    expect(isEdited(await find('s1'))).toBe(false)
  })
})
