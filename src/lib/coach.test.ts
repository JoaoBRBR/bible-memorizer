import { describe, expect, it } from 'vitest'
import { BANDS, MAX_STAGE, advanceStage, pickTarget, stageToPlay, stageUrl, tierOf, variantFor, type Candidate } from './coach'

const NOW = 1_000_000
const cand = (o: Partial<Candidate> & { chunkId: string }): Candidate => ({
  memoryId: 'm', order: 0, learned: false, dueAt: null, mastery: 0, ...o,
})

describe('bands', () => {
  const minTier = (band: typeof BANDS[number]) => Math.min(...band.map((v) => tierOf(v.game, v.level)))
  it('every band offers several different games', () => {
    for (const band of BANDS) {
      expect(band.length).toBeGreaterThanOrEqual(2)
      expect(new Set(band.map((v) => v.game)).size).toBe(band.length)
    }
  })
  it('bands get harder: the weakest test never gets weaker, and the last band is free recall', () => {
    const tiers = BANDS.map(minTier)
    expect([...tiers]).toEqual([...tiers].sort())
    expect(BANDS[MAX_STAGE].every((v) => tierOf(v.game, v.level) === 3)).toBe(true)
  })
  it('the first band includes recognition (word order)', () => expect(BANDS[0].some((v) => v.game === 'order')).toBe(true))
  it('game levels never go down inside a game as the bands rise', () => {
    for (const game of ['order', 'fade-letters', 'fade-type', 'choose', 'next'] as const) {
      const levels = BANDS.flatMap((b) => b.filter((v) => v.game === game).map((v) => v.level))
      expect([...levels]).toEqual([...levels].sort((a, b) => a - b))
    }
  })
  it('rotates through the variants so a chunk is not practised the same way twice in a row', () => {
    const n = BANDS[1].length
    const seen = Array.from({ length: n + 1 }, (_, plays) => variantFor(1, plays).game)
    expect(seen[0]).not.toBe(seen[1])
    expect(seen[1]).not.toBe(seen[2])
    expect(seen[n]).toBe(seen[0]) // wraps around
  })
})

describe('pick the word in the ladder', () => {
  it('is offered in the first five bands, one level per band, as recognition', () => {
    for (let stage = 0; stage <= 4; stage++) {
      const v = BANDS[stage].find((x) => x.game === 'choose')
      expect(v, `band ${stage}`).toBeDefined()
      expect(v!.level).toBe(stage)
      expect(tierOf('choose', v!.level)).toBe(1)
    }
    expect(BANDS.slice(5).some((b) => b.some((x) => x.game === 'choose'))).toBe(false) // free recall stages don't need it
  })
  it('has its own route', () => {
    expect(stageUrl('m', 'c', 2, BANDS[2].findIndex((v) => v.game === 'choose'))).toBe('/memory/m/choose/c?coach=1&stage=2&level=2')
  })
})

describe('what comes next in the ladder', () => {
  it('climbs from picking to first letters to typing to saying it, one level per stage', () => {
    const levels = [2, 3, 4, 5, 6].map((stage) => BANDS[stage].find((x) => x.game === 'next')?.level)
    expect(levels).toEqual([0, 1, 2, 3, 3])
  })
  it('asks more of you as the level rises', () => {
    expect([0, 1, 2, 3].map((l) => tierOf('next', l))).toEqual([1, 2, 3, 3])
    expect(BANDS[MAX_STAGE].every((v) => tierOf(v.game, v.level) === 3)).toBe(true)
  })
  it('has its own route', () => {
    expect(stageUrl('m', 'c', 4, BANDS[4].findIndex((v) => v.game === 'next'))).toBe('/memory/m/next/c?coach=1&stage=4&level=2')
  })
})

describe('tierOf', () => {
  it('matches the games', () => {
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
  it('starts a new chunk with word order and its first gap level', () => {
    expect(stageUrl('m', 'c', 0)).toBe('/memory/m/order/c?coach=1&stage=0&level=0')
  })
  it('rotates the game with the number of plays', () => {
    expect(stageUrl('m', 'c', 0, 1)).toBe('/memory/m/letters/c?coach=1&stage=0&level=0')
    expect(stageUrl('m', 'c', 0, 2)).toBe('/memory/m/fade/c/letters?coach=1&stage=0&level=0')
    expect(stageUrl('m', 'c', 2, 2)).toBe('/memory/m/fade/c/type?coach=1&stage=2&level=1')
    expect(stageUrl('m', 'c', 3, 1)).toBe('/memory/m/fade/c/letters?coach=1&stage=3&level=3')
  })
  it('the top band includes free recall', () => {
    expect(stageUrl('m', 'c', MAX_STAGE, 1)).toBe(`/memory/m/type/c?coach=1&stage=${MAX_STAGE}&level=0`)
  })
  it('clamps a bad stage (also old saved stages from the earlier ladder)', () => {
    expect(stageUrl('m', 'c', 99)).toContain(`stage=${MAX_STAGE}`)
    expect(stageUrl('m', 'c', -4)).toContain('stage=0')
  })
})

describe('pickTarget with locks', () => {
  it('never picks a locked chunk, even a new one', () => {
    const r = pickTarget([
      cand({ chunkId: 'a', learned: true, dueAt: NOW + 5000, mastery: 0.4, order: 0 }),
      cand({ chunkId: 'b', learned: false, locked: true, order: 1 }),
    ], NOW)
    expect(r?.candidate.chunkId).toBe('a')
    expect(r?.reason).toBe('practice')
  })
  it('is null when everything is locked', () => {
    expect(pickTarget([cand({ chunkId: 'b', locked: true })], NOW)).toBeNull()
  })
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
