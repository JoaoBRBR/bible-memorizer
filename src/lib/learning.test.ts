import { describe, expect, it } from 'vitest'
import { Rating, type Grade } from 'ts-fsrs'
import type { CardRecord, Memory } from './db'
import { computeChunkInfos, describePlan, planNext, summarizeInfos } from './learning'
import { reviewCard } from './srs'

const now = new Date('2026-03-01T10:00:00Z')
const seg = (id: string) => ({ id, kind: 'bible' as const, bookId: 'MAT', chapter: 5, verse: 1, text: 't', original: 't' })
const memory = (id: string, updatedAt: number, chunks: string[][]): Memory => ({
  id, title: id, translationId: 'x', translationName: 'X', bookId: 'MAT', bookName: 'Mat', createdAt: 0, updatedAt,
  chunks: chunks.map((segs, i) => ({ id: `${id}-c${i}`, title: `Chunk ${i}`, icon: i === 0 ? '🙏' : undefined, segments: segs.map(seg) })),
})
const record = (segId: string, m: Memory, chunkId: string, when: Date, rating: Grade = Rating.Good): CardRecord => {
  const card = reviewCard(null, rating, when)
  return { id: segId, memoryId: m.id, chunkId, card, due: card.due.getTime(), updatedAt: when.getTime() }
}

describe('computeChunkInfos', () => {
  const m = memory('m1', 10, [['s1', 's2'], ['s3']])
  it('marks everything new when nothing was played', () => {
    const infos = computeChunkInfos([m], [], [], now)
    expect(infos.map((i) => [i.learned, i.mastery, i.dueAt, i.stage])).toEqual([[false, 0, null, 0], [false, 0, null, 0]])
    expect(infos[0].icon).toBe('🙏')
    expect(infos[0].segmentCount).toBe(2)
  })
  it('averages mastery over ALL verses of a chunk, so a half-played chunk is not full', () => {
    const half = computeChunkInfos([m], [record('s1', m, 'm1-c0', now)], [], now)[0]
    const both = computeChunkInfos([m], [record('s1', m, 'm1-c0', now), record('s2', m, 'm1-c0', now)], [], now)[0]
    expect(half.mastery).toBeGreaterThan(0)
    expect(half.mastery).toBeCloseTo(both.mastery / 2)
  })
  it('counts due verses and the earliest due time', () => {
    const rec = record('s1', m, 'm1-c0', new Date('2026-01-01T10:00:00Z'))
    const info = computeChunkInfos([m], [rec], [], now)[0]
    expect(info.learned).toBe(true)
    expect(info.dueCount).toBe(1)
    expect(info.dueAt).toBe(rec.due)
  })
  it('reads saved coach stages and orders recent memories first', () => {
    const older = memory('m0', 1, [['x1']])
    const infos = computeChunkInfos([older, m], [], [{ id: 'm1-c1', memoryId: 'm1', stage: 4, updatedAt: 0 }], now)
    expect(infos.map((i) => i.chunkId)).toEqual(['m1-c0', 'm1-c1', 'm0-c0'])
    expect(infos[1].stage).toBe(4)
  })
})

describe('planNext', () => {
  const m = memory('m1', 10, [['s1'], ['s2']])
  it('starts a brand-new memory at the first chunk with the easiest game', () => {
    const plan = planNext(computeChunkInfos([m], [], [], now), now)!
    expect(plan.reason).toBe('new')
    expect(plan.info.chunkId).toBe('m1-c0')
    expect(plan.url).toBe('/memory/m1/order/m1-c0?coach=1&stage=0&level=0')
  })
  const cleared0 = { id: 'm1-c0', memoryId: 'm1', stage: 5, cleared: true, updatedAt: 0 }
  it('prefers an overdue chunk over a new one', () => {
    // chunk 0 is cleared, so chunk 1 is open and was practised long ago
    const rec = record('s2', m, 'm1-c1', new Date('2026-01-01T10:00:00Z'))
    const plan = planNext(computeChunkInfos([m], [rec], [cleared0], now), now)!
    expect(plan.reason).toBe('due')
    expect(plan.info.chunkId).toBe('m1-c1')
  })
  it('ignores progress on a chunk that is still locked, but keeps it', () => {
    const rec = record('s2', m, 'm1-c1', new Date('2026-01-01T10:00:00Z')) // free play on the locked chunk, now overdue
    const infos = computeChunkInfos([m], [rec], [], now)
    expect(infos[1]).toMatchObject({ locked: true, learned: true })
    expect(infos[1].mastery).toBeGreaterThan(0)
    expect(planNext(infos, now)!.info.chunkId).toBe('m1-c0') // not the locked one, even though it is due
  })
  it('backs off a stage when the verses have faded', () => {
    const rec = record('s2', m, 'm1-c1', new Date('2025-06-01T10:00:00Z'))
    const infos = computeChunkInfos([m], [rec], [cleared0, { id: 'm1-c1', memoryId: 'm1', stage: 4, updatedAt: 0 }], now)
    expect(planNext(infos, now)!.stageLabelIndex).toBe(3)
  })
})

describe('describePlan', () => {
  it('describes each situation', () => {
    expect(describePlan(null, 0)).toMatch(/Nothing/)
    const m = memory('m1', 10, [['s1']])
    const fresh = planNext(computeChunkInfos([m], [], [], now), now)
    expect(describePlan(fresh, 0)).toBe('Learn: Chunk 0')
  })
})

describe('summarizeInfos', () => {
  const m = memory('m1', 10, [['s1', 's2', 's3'], ['s4']])
  it('is empty for nothing', () => expect(summarizeInfos([], now.getTime())).toEqual({ mastery: 0, dueChunks: 0, verses: 0 }))
  it('weights mastery by verse count and counts due chunks', () => {
    const old = new Date('2026-01-01T10:00:00Z')
    const infos = computeChunkInfos([m], ['s1', 's2', 's3'].map((id) => record(id, m, 'm1-c0', old)), [], now)
    const sum = summarizeInfos(infos, now.getTime())
    expect(sum.verses).toBe(4)
    expect(sum.dueChunks).toBe(1)
    expect(sum.mastery).toBeCloseTo((infos[0].mastery * 3) / 4)
  })
})
