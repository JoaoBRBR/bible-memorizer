import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { BANDS, CLEAR_STAGE } from './coach'
import { db, type Memory } from './db'
import { usePace } from './pace'
import { finishRun, loadChunkInfos, loadPlan, planFor, recordPlay } from './learning'

const seg = (id: string, verse: number) => ({ id, kind: 'bible' as const, bookId: 'MAT', chapter: 5, verse, text: `verse ${verse}`, original: `verse ${verse}` })
const memory: Memory = {
  id: 'm1', title: 'Beatitudes', translationId: 'x', translationName: 'X', bookId: 'MAT', bookName: 'Mat',
  createdAt: 0, updatedAt: 1,
  chunks: [
    { id: 'c1', title: 'One', segments: [seg('s1', 1), seg('s2', 2)] },
    { id: 'c2', title: 'Two', segments: [seg('s3', 3)] },
  ],
}

const play = (chunkId: string, segIds: string[], score: number, coachStage: number | null, game: 'order' | 'type' = 'order', level = 0) =>
  recordPlay(
    { memoryId: 'm1', chunkId, game, level, segments: segIds.map((segId) => ({ segId, score })), score },
    coachStage === null ? null : { stage: coachStage },
  )

beforeEach(async () => {
  await Promise.all([db.memories.clear(), db.cards.clear(), db.coach.clear(), db.attempts.clear()])
  await db.memories.add(memory)
})

describe('learning flow', () => {
  it('starts a new memory at chunk 1 with the easiest game', async () => {
    const plan = await loadPlan('m1')
    expect(plan?.reason).toBe('new')
    expect(plan?.info.chunkId).toBe('c1')
    expect(plan?.url).toBe('/memory/m1/order/c1?coach=1&stage=0&level=0')
  })

  it('a coached game schedules each verse and saves the stage; the next chunk stays locked', async () => {
    const out = await play('c1', ['s1', 's2'], 0.95, 0)
    expect(out).toEqual({ stage: 1, change: 'up' })
    expect(await db.cards.count()).toBe(2)
    expect((await db.coach.get('c1'))?.stage).toBe(1)

    const infos = await loadChunkInfos('m1')
    expect(infos[0].learned).toBe(true)
    expect(infos[0].mastery).toBeGreaterThan(0)
    expect(infos[1].learned).toBe(false)
    expect(infos[1].locked).toBe(true)
    expect(infos[0].locked).toBe(false)

    const plan = await loadPlan('m1')
    expect(plan?.info.chunkId).toBe('c1') // keeps practising chunk 1 until it is solid
    expect(plan?.reason).toBe('practice')
  })

  it('chunk 2 unlocks for good once chunk 1 reaches the clear stage', async () => {
    await db.coach.put({ id: 'c1', memoryId: 'm1', stage: CLEAR_STAGE - 1, updatedAt: 0 })
    const out = await play('c1', ['s1', 's2'], 0.95, CLEAR_STAGE - 1)
    expect(out?.stage).toBe(CLEAR_STAGE)
    expect((await db.coach.get('c1'))?.cleared).toBe(true)

    let infos = await loadChunkInfos('m1')
    expect(infos[1].locked).toBe(false)
    expect((await loadPlan('m1'))?.info.chunkId).toBe('c2')

    // a bad run later pushes the stage down, but the unlock stays
    await play('c1', ['s1', 's2'], 0.1, CLEAR_STAGE)
    infos = await loadChunkInfos('m1')
    expect(infos[0].stage).toBeLessThan(CLEAR_STAGE)
    expect(infos[1].locked).toBe(false)
  })

  it('counts the steps still needed', async () => {
    await db.coach.put({ id: 'c1', memoryId: 'm1', stage: 3, updatedAt: 0 })
    expect((await loadChunkInfos('m1'))[0].stepsToClear).toBe(CLEAR_STAGE - 3)
  })

  it('free play of a locked chunk saves its progress but does not unlock it', async () => {
    await play('c2', ['s3'], 1, null, 'type')
    const infos = await loadChunkInfos('m1')
    expect(infos[1].locked).toBe(true)
    expect(infos[1].learned).toBe(true)
    expect(infos[1].mastery).toBeGreaterThan(0) // the progress is kept
    expect((await loadPlan('m1'))?.info.chunkId).toBe('c1') // the coach still works on the open chunk
  })

  it('such progress comes back into play once the chunk unlocks', async () => {
    await play('c2', ['s3'], 1, null, 'type')
    const before = (await loadChunkInfos('m1'))[1].mastery
    await db.coach.put({ id: 'c1', memoryId: 'm1', stage: CLEAR_STAGE, cleared: true, updatedAt: 0 })
    const after = (await loadChunkInfos('m1'))[1]
    expect(after.locked).toBe(false)
    expect(after.mastery).toBe(before)
  })

  it('rotates the game between coached plays of the same chunk', async () => {
    const urls: string[] = []
    let stage = 0
    for (let i = 0; i < 3; i++) {
      // like tapping chunk 1 on the map
      const info = (await loadChunkInfos('m1')).find((c) => c.chunkId === 'c1')!
      urls.push(planFor(info).url.split('?')[0])
      const out = await play('c1', ['s1', 's2'], 0.7, stage) // 0.7: stays in the same band
      stage = out!.stage
    }
    expect(stage).toBe(0)
    expect(urls).toEqual(['/memory/m1/order/c1', '/memory/m1/letters/c1', '/memory/m1/fade/c1/letters'])
    expect((await db.coach.get('c1'))?.plays).toBe(3)
  })

  it('never starts verse order on a one-verse chunk, but does on a bigger one', async () => {
    const [big, small] = await loadChunkInfos('m1')
    const at = (info: typeof big) => ({ ...info, stage: 1, plays: 3, retention: null })
    expect(planFor(at(small)).variant.game).not.toBe('versorder')
    expect(planFor(at(big)).variant.game).toBe('versorder')
    expect(planFor(at(big)).url).toBe('/memory/m1/verses/c1?coach=1&stage=1&level=0')
  })

  it('never starts "what comes next" where nothing comes before: only the first verse of a one-verse memory', async () => {
    const [first, second] = await loadChunkInfos('m1') // c1 has two verses, c2 has one and follows c1
    expect(first.transitions).toBe(1) // verse 2 follows verse 1 (verse 1 itself follows nothing)
    expect(second.transitions).toBe(1) // its single verse follows the last verse of chunk 1
    const nextStage = (info: typeof first, stage: number) => ({ ...info, stage, plays: 0, retention: null })
    expect(planFor(nextStage(second, 2)).variant.game).toBe('order') // plays 0 is the first variant: unaffected
    const lonely = { ...first, transitions: 0, stage: 2, plays: BANDS[2].findIndex((v) => v.game === 'next'), retention: null }
    expect(planFor(lonely).variant.game).not.toBe('next')
    expect(planFor({ ...lonely, transitions: 1 }).variant.game).toBe('next')
  })

  it('a finished run records an attempt and schedules the verses', async () => {
    const out = await finishRun({
      memoryId: 'm1', chunkId: 'c1', game: 'cards', level: 0, segments: [{ segId: 's1', score: 1 }, { segId: 's2', score: 0.7 }],
      score: 0.85, durationMs: 1000, hinted: true, weak: ['s2'], coached: { stage: 0 }, units: 10,
    })
    expect(out).toEqual({ stage: 1, change: 'up' })
    expect(await db.cards.count()).toBe(2)
    const [a] = await db.attempts.toArray()
    expect(a).toMatchObject({ game: 'cards', chunkId: 'c1', weakSegments: ['s2'] })
  })

  describe('speed', () => {
    const past = async (n = 4) => {
      for (let i = 0; i < n; i++) {
        await db.attempts.add({ id: `a${i}`, memoryId: 'm1', chunkId: 'c1', game: 'type', accuracy: 1, wpm: 0, durationMs: 20000, hinted: false, words: 10, at: Date.now() - (i + 2) * 3_600_000 })
      }
    }
    // free recall (Easy is possible) so the rating cap for slow games is visible in the stability
    const run = (durationMs: number) => recordPlay(
      { memoryId: 'm1', chunkId: 'c1', game: 'type', level: 0, score: 1, segments: [{ segId: 's1', score: 1 }], durationMs, units: 10 }, { stage: 0 },
    )

    it('a correct but much slower game does not move the chunk up, and its verses are not rated Easy', async () => {
      await past()
      const out = await run(60000) // 6 s per word instead of 2
      expect(out).toEqual({ stage: 0, change: 'same' })
      expect(usePace.getState().pace).toBe('slower')
      const slow = (await db.cards.get('s1'))!.card.stability
      await db.cards.clear()
      await db.attempts.clear()
      await past()
      await run(20000)
      expect((await db.cards.get('s1'))!.card.stability).toBeGreaterThan(slow)
    })
    it('a usual or faster game moves up as before', async () => {
      await past()
      expect(await run(20000)).toEqual({ stage: 1, change: 'up' })
      expect(usePace.getState().pace).toBe('steady')
      await db.coach.clear()
      expect(await run(8000)).toEqual({ stage: 1, change: 'up' })
      expect(usePace.getState().pace).toBe('faster')
    })
    it('says nothing without enough history, and ignores games that started after this one', async () => {
      await past(2)
      await run(60000)
      expect(usePace.getState().pace).toBeNull()
    })
  })

  it('free play schedules verses but does not touch the coach ladder', async () => {
    const out = await play('c1', ['s1'], 1, null, 'type')
    expect(out).toBeNull()
    expect(await db.cards.count()).toBe(1)
    expect(await db.coach.count()).toBe(0)
  })

  it('a weak run moves the stage back down', async () => {
    await db.coach.put({ id: 'c1', memoryId: 'm1', stage: 3, updatedAt: 0 })
    const out = await play('c1', ['s1', 's2'], 0.2, 3)
    expect(out).toEqual({ stage: 2, change: 'down' })
  })

  it('a recognition game cannot push a verse as far as free recall', async () => {
    await play('c1', ['s1'], 1, null, 'order') // tier 1, capped at Hard
    await play('c2', ['s3'], 1, null, 'type') // tier 3, Easy
    const weak = (await db.cards.get('s1'))!.card
    const strong = (await db.cards.get('s3'))!.card
    expect(strong.stability).toBeGreaterThan(weak.stability)
  })

  it('brings a chunk back as "due" once its date passes, and resumes at its saved stage', async () => {
    await db.coach.put({ id: 'c1', memoryId: 'm1', stage: 4, updatedAt: 0 })
    await play('c1', ['s1', 's2'], 0.9, null, 'type')
    // pretend the cards fell due a long time ago
    const past = Date.now() - 400 * 86400000
    for (const r of await db.cards.toArray()) {
      r.card.due = new Date(past); r.card.last_review = new Date(past - 5 * 86400000); r.due = past
      await db.cards.put(r)
    }
    const plan = await loadPlan('m1')
    expect(plan?.reason).toBe('due')
    expect(plan?.info.chunkId).toBe('c1')
    expect(plan?.info.dueCount).toBe(2)
    expect(plan?.stageLabelIndex).toBe(3) // faded memory: one step easier than the saved stage 4
  })
})
