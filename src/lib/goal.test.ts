import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { exportBackup, importBackup, validateBackup } from './backup'
import { db, type Attempt } from './db'
import { backfillGoalDays, installGoalTracking, noteGoalReached, pauseGoalTracking } from './goal'
import { dayKey } from './streak'
import { useSettings } from '../store'

const NOW = new Date(2026, 10, 27, 15)
const att = (i: number, at: number): Attempt => ({ id: `a${i}-${at}`, memoryId: 'm', chunkId: 'c', game: 'order', accuracy: 1, wpm: 0, durationMs: 1, hinted: false, at })
const games = (n: number, day: Date) => Array.from({ length: n }, (_, i) => att(i, new Date(day.getFullYear(), day.getMonth(), day.getDate(), 8, i).getTime()))
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

beforeEach(async () => {
  await Promise.all([db.attempts.clear(), db.goalDays.clear()])
  useSettings.setState({ dailyGoal: 3 })
  pauseGoalTracking(false)
})

describe('noteGoalReached', () => {
  it('writes nothing until the goal is reached, then writes the day once with the goal that applied', async () => {
    await db.attempts.bulkAdd(games(2, NOW))
    expect(await noteGoalReached(NOW)).toBe(false)
    expect(await db.goalDays.count()).toBe(0)
    await db.attempts.add(att(9, NOW.getTime()))
    expect(await noteGoalReached(NOW)).toBe(true)
    expect(await db.goalDays.get(dayKey(NOW.getTime()))).toMatchObject({ goal: 3, count: 3 })
    expect(await noteGoalReached(NOW)).toBe(false) // already written
  })
  it('changing the goal later does not rewrite a day that already counted', async () => {
    await db.attempts.bulkAdd(games(3, NOW))
    await noteGoalReached(NOW)
    useSettings.setState({ dailyGoal: 20 })
    await noteGoalReached(NOW)
    expect(await db.goalDays.get(dayKey(NOW.getTime()))).toMatchObject({ goal: 3 })
  })
  it('only counts the games of that day', async () => {
    await db.attempts.bulkAdd([...games(5, new Date(2026, 10, 26)), ...games(2, NOW)])
    expect(await noteGoalReached(NOW)).toBe(false)
  })
  it('does nothing while an import is running', async () => {
    await db.attempts.bulkAdd(games(3, NOW))
    pauseGoalTracking(true)
    expect(await noteGoalReached(NOW)).toBe(false)
  })
})

describe('tracking new games', () => {
  it('records the day by itself when the game that completes the goal is saved', async () => {
    installGoalTracking()
    const today = new Date()
    await db.attempts.bulkAdd(games(2, today))
    await wait(100)
    expect(await db.goalDays.count()).toBe(0)
    await db.attempts.add(att(7, Date.now()))
    await wait(150)
    expect((await db.goalDays.toArray()).map((d) => d.id)).toEqual([dayKey(Date.now())])
  })
})

describe('backfillGoalDays', () => {
  it('marks earlier days that met the goal, once, and not today', async () => {
    await db.attempts.bulkAdd([...games(3, new Date(2026, 10, 24)), ...games(2, new Date(2026, 10, 25)), ...games(4, new Date(2026, 10, 26)), ...games(5, NOW)])
    expect(await backfillGoalDays(NOW)).toBe(2)
    expect((await db.goalDays.toArray()).filter((d) => !d.id.startsWith('__')).map((d) => [d.id, d.backfilled])).toEqual([['2026-11-24', true], ['2026-11-26', true]])
    // a later change of the goal must not mark more old days
    useSettings.setState({ dailyGoal: 1 })
    expect(await backfillGoalDays(NOW)).toBe(0)
    expect(await db.goalDays.count()).toBe(3) // two days and the "done" marker
  })
})

describe('backup', () => {
  it('carries the goal days, accepts older files without them, and records nothing while restoring', async () => {
    await db.memories.add({ id: 'm', title: 't', translationId: 'x', translationName: 'X', bookId: 'MAT', bookName: 'Mat', createdAt: 0, updatedAt: 0, chunks: [] })
    await db.goalDays.put({ id: '2026-11-20', goal: 5, count: 6, at: 1 })
    const backup = JSON.parse(JSON.stringify(await exportBackup()))
    await Promise.all([db.memories.clear(), db.goalDays.clear()])
    const v = validateBackup(backup)
    if (v.ok) await importBackup(v.backup)
    expect((await db.goalDays.get('2026-11-20'))?.goal).toBe(5)

    const { goalDays: _omit, ...old } = backup
    const vOld = validateBackup(old)
    expect(vOld.ok).toBe(true)
    if (vOld.ok) await importBackup(vOld.backup)
    expect(await db.goalDays.count()).toBe(0)
  })
})
