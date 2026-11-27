import { describe, expect, it } from 'vitest'
import { LADDER, MAX_STAGE, advanceStage, pickTarget, stageToPlay, stageUrl, tierOf, type Candidate } from './coach'

const NOW = 1_000_000
const cand = (o: Partial<Candidate> & { chunkId: string }): Candidate => ({
  memoryId: 'm', order: 0, learned: false, dueAt: null, mastery: 0, ...o,
})

describe('ladder', () => {
  it('goes from weaker to stronger tests', () => {
    const tiers = LADDER.map((s) => s.tier)
    expect([...tiers]).toEqual([...tiers].sort())
    expect(LADDER[0].tier).toBe(1)
    expect(LADDER[MAX_STAGE].tier).toBe(3)
  })
  it('tierOf matches the games', () => {
    expect(tierOf('order', 3)).toBe(1)
    expect(tierOf('fade-type', 1)).toBe(2)
    expect(tierOf('fade-type', 5)).toBe(3)
    expect(tierOf('type', 0)).toBe(3)
  })
})

describe('advanceStage', () => {
  it('moves up after a strong score, capped', () => {
    expect(advanceStage(0, 0.9)).toEqual({ stage: 1, change: 'up' })
    expect(advanceStage(MAX_STAGE, 1)).toEqual({ stage: MAX_STAGE, change: 'same' })
  })
  it('moves down after a weak score, floored', () => {
    expect(advanceStage(4, 0.3)).toEqual({ stage: 3, change: 'down' })
    expect(advanceStage(0, 0)).toEqual({ stage: 0, change: 'same' })
  })
  it('holds in between', () => expect(advanceStage(2, 0.7)).toEqual({ stage: 2, change: 'same' }))
})

describe('stageToPlay', () => {
  it('uses the saved stage normally', () => expect(stageToPlay(4, 0.95)).toBe(4))
  it('backs off one step when memory has faded', () => expect(stageToPlay(4, 0.5)).toBe(3))
  it('never goes below 0 or above the max', () => {
    expect(stageToPlay(0, 0.1)).toBe(0)
    expect(stageToPlay(99, null)).toBe(MAX_STAGE)
  })
  it('ignores retrievability for never-reviewed chunks', () => expect(stageToPlay(2, null)).toBe(2))
})

describe('stageUrl', () => {
  it('routes each game with coach params', () => {
    expect(stageUrl('m', 'c', 0)).toBe('/memory/m/order/c?coach=1&stage=0&level=0')
    expect(stageUrl('m', 'c', 2)).toBe('/memory/m/fade/c/letters?coach=1&stage=2&level=0')
    expect(stageUrl('m', 'c', 5)).toBe('/memory/m/fade/c/type?coach=1&stage=5&level=3')
    expect(stageUrl('m', 'c', MAX_STAGE)).toBe(`/memory/m/type/c?coach=1&stage=${MAX_STAGE}&level=0`)
  })
  it('clamps a bad stage', () => expect(stageUrl('m', 'c', 99)).toContain(`stage=99`))
})

describe('pickTarget', () => {
  it('is null with nothing to pick', () => expect(pickTarget([], NOW)).toBeNull())
  it('picks the most overdue chunk first', () => {
    const r = pickTarget([
      cand({ chunkId: 'a', learned: true, dueAt: NOW - 10 }),
      cand({ chunkId: 'b', learned: true, dueAt: NOW - 500 }),
      cand({ chunkId: 'c', learned: false }),
    ], NOW)
    expect(r?.candidate.chunkId).toBe('b')
    expect(r?.reason).toBe('due')
  })
  it('picks the next new chunk in order when nothing is due', () => {
    const r = pickTarget([
      cand({ chunkId: 'a', order: 0, learned: true, dueAt: NOW + 100 }),
      cand({ chunkId: 'c', order: 2 }),
      cand({ chunkId: 'b', order: 1 }),
    ], NOW)
    expect(r?.candidate.chunkId).toBe('b')
    expect(r?.reason).toBe('new')
  })
  it('falls back to the weakest chunk', () => {
    const r = pickTarget([
      cand({ chunkId: 'a', order: 0, learned: true, dueAt: NOW + 100, mastery: 0.8 }),
      cand({ chunkId: 'b', order: 1, learned: true, dueAt: NOW + 100, mastery: 0.3 }),
    ], NOW)
    expect(r?.candidate.chunkId).toBe('b')
    expect(r?.reason).toBe('practice')
  })
  it('does not call a never-reviewed chunk due', () => {
    const r = pickTarget([cand({ chunkId: 'a', learned: false, dueAt: null })], NOW)
    expect(r?.reason).toBe('new')
  })
})
