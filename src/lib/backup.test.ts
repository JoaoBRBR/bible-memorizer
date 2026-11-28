import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { backupFileName, exportBackup, importBackup, validateBackup } from './backup'
import { db, type Memory } from './db'
import { recordPlay } from './learning'

const seg = (id: string, verse: number) => ({ id, kind: 'bible' as const, bookId: 'MAT', chapter: 5, verse, text: `verse ${verse}`, original: `verse ${verse}` })
const memory = (id: string): Memory => ({
  id, title: `Memory ${id}`, translationId: 'x', translationName: 'X', bookId: 'MAT', bookName: 'Mat', createdAt: 0, updatedAt: 1,
  chunks: [{ id: `${id}-c`, title: 'One', segments: [seg(`${id}-s1`, 1)] }],
})
const clear = () => Promise.all([db.memories.clear(), db.attempts.clear(), db.progress.clear(), db.cards.clear(), db.coach.clear(), db.marks.clear(), db.exams.clear()])

beforeEach(clear)

describe('backup', () => {
  it('exports everything and restores it on an empty device', async () => {
    await db.memories.add(memory('a'))
    await recordPlay({ memoryId: 'a', chunkId: 'a-c', game: 'order', level: 0, score: 1, segments: [{ segId: 'a-s1', score: 1 }] }, { stage: 0 })
    const backup = await exportBackup()
    const copy = JSON.parse(JSON.stringify(backup))
    await clear()
    const v = validateBackup(copy)
    expect(v.ok).toBe(true)
    if (v.ok) await importBackup(v.backup)
    expect(await db.memories.count()).toBe(1)
    expect(await db.cards.count()).toBe(1)
    expect((await db.coach.get('a-c'))?.stage).toBe(1)
    expect(await exportBackup()).toEqual({ ...backup, exportedAt: expect.any(Number) })
  })

  it('keeps the words marked as missed, and accepts older files without marks', async () => {
    await db.memories.add(memory('a'))
    await db.marks.add({ id: 'a-s1', memoryId: 'a', words: [{ i: 2, ok: 1 }], updatedAt: 5 })
    const backup = JSON.parse(JSON.stringify(await exportBackup()))
    await clear()
    const v = validateBackup(backup)
    if (v.ok) await importBackup(v.backup)
    expect((await db.marks.get('a-s1'))?.words).toEqual([{ i: 2, ok: 1 }])

    const { marks: _omit, ...old } = backup
    const vOld = validateBackup(old)
    expect(vOld.ok).toBe(true)
    if (vOld.ok) await importBackup(vOld.backup)
    expect(await db.marks.count()).toBe(0)
  })

  it('keeps final test results, and accepts older files without them', async () => {
    await db.memories.add(memory('a'))
    await db.exams.add({ id: 'e1', memoryId: 'a', at: 5, mode: 'letters', spotScore: 1, runScore: 0.95, score: 0.96, passed: true })
    const backup = JSON.parse(JSON.stringify(await exportBackup()))
    await clear()
    const v = validateBackup(backup)
    if (v.ok) await importBackup(v.backup)
    expect((await db.exams.get('e1'))?.mode).toBe('letters')

    const { exams: _omit, ...old } = backup
    const vOld = validateBackup(old)
    expect(vOld.ok).toBe(true)
    if (vOld.ok) await importBackup(vOld.backup)
    expect(await db.exams.count()).toBe(0)
  })

  it('import replaces what is on the device', async () => {
    await db.memories.add(memory('a'))
    const backup = await exportBackup()
    await clear()
    await db.memories.add(memory('b'))
    await importBackup(backup)
    expect((await db.memories.toArray()).map((m) => m.id)).toEqual(['a'])
  })

  it('a failing import changes nothing', async () => {
    await db.memories.add(memory('keep'))
    const bad = { ...(await exportBackup()), memories: [memory('x'), memory('x')] }
    await expect(importBackup(bad)).rejects.toThrow()
    expect((await db.memories.toArray()).map((m) => m.id)).toEqual(['keep'])
  })

  it('rejects files that are not valid backups', () => {
    expect(validateBackup(null)).toEqual({ ok: false, error: 'not-backup' })
    expect(validateBackup({ hello: 1 })).toEqual({ ok: false, error: 'not-backup' })
    expect(validateBackup({ app: 'memorizer', version: 99 })).toEqual({ ok: false, error: 'newer' })
    expect(validateBackup({ app: 'memorizer', version: 1, memories: [], attempts: [], progress: [], cards: [] })).toEqual({ ok: false, error: 'damaged' })
    const noText = { app: 'memorizer', version: 1, attempts: [], progress: [], cards: [], coach: [], memories: [{ id: 'a', title: 't', chunks: [{ title: 'c', segments: [{ id: 's' }] }] }] }
    expect(validateBackup(noText)).toEqual({ ok: false, error: 'damaged' })
  })

  it('names the file by date', () => {
    expect(backupFileName(new Date(2026, 10, 27))).toBe('memorizer-backup-2026-11-27.json')
  })
})

describe('old translation names', () => {
  it('drops the "(test only)" label, in saves and in imported backups', async () => {
    const { cleanTranslationName } = await import('./names')
    expect(cleanTranslationName('Almeida Revista e Corrigida (test only)')).toBe('Almeida Revista e Corrigida')
    expect(cleanTranslationName('Bíblia Livre')).toBe('Bíblia Livre')

    await clear()
    const old = { ...memory('a'), translationName: 'Nova Versão Internacional (test only)' }
    await importBackup({ app: 'memorizer', version: 1, exportedAt: 0, memories: [old], attempts: [], progress: [], cards: [], coach: [] })
    expect((await db.memories.get('a'))?.translationName).toBe('Nova Versão Internacional')
  })
})
