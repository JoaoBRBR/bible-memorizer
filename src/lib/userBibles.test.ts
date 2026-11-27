import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { loadTranslation } from './bible'
import { db } from './db'
import { addUserBible, isUserBible, parseBibleFile, removeUserBible, userBibleInfos } from './userBibles'

const book = (name: string) => ({ name, chapters: [['In the  beginning ', 'second verse'], ['next']] })
const file = (n = 66) => JSON.stringify(Array.from({ length: n }, (_, i) => book(`Book ${i + 1}`)))

beforeEach(() => db.userBibles.clear())

describe('parseBibleFile', () => {
  it('accepts a 66-book file, assigns ids and cleans spaces', () => {
    const r = parseBibleFile(file(), ' My ARC ')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.translation.name).toBe('My ARC')
    expect(r.translation.books).toHaveLength(66)
    expect(r.translation.books[0].id).toBe('GEN')
    expect(r.translation.books[65].id).toBe('REV')
    expect(r.translation.books[0].chapters[0][0]).toBe('In the beginning')
    expect(isUserBible(r.translation.id)).toBe(true)
  })
  it('rejects things that are not a Bible', () => {
    expect(parseBibleFile('nope', 'x')).toEqual({ ok: false, error: 'not-json' })
    expect(parseBibleFile(file(65), 'x')).toEqual({ ok: false, error: 'format' })
    expect(parseBibleFile('{}', 'x')).toEqual({ ok: false, error: 'format' })
    const bad = JSON.stringify(Array.from({ length: 66 }, () => ({ name: 'x', chapters: [[1, 2]] })))
    expect(parseBibleFile(bad, 'x')).toEqual({ ok: false, error: 'format' })
  })
})

describe('user bibles in the database', () => {
  it('can be listed, loaded like any translation, and removed', async () => {
    const r = parseBibleFile(file(), 'Mine')
    if (!r.ok) throw new Error('parse')
    await addUserBible(r.translation)
    expect((await userBibleInfos()).map((i) => i.name)).toEqual(['Mine'])
    expect((await loadTranslation(r.translation.id)).books[1].name).toBe('Book 2')
    await removeUserBible(r.translation.id)
    expect(await userBibleInfos()).toEqual([])
    await expect(loadTranslation(r.translation.id)).rejects.toThrow()
  })
})
