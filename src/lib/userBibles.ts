import { useLiveQuery } from 'dexie-react-hooks'
import type { Translation } from './bible'
import { BOOK_IDS } from './bookIds'
import { db } from './db'

export const USER_PREFIX = 'user-'
export const isUserBible = (id: string) => id.startsWith(USER_PREFIX)

export type ParseError = 'not-json' | 'format'

/**
 * Turn a Bible file into a translation. Expected: a JSON list of 66 books in canonical order,
 * each `{ name, chapters: string[][] }` (the format of the damarals/biblias collection).
 */
export function parseBibleFile(text: string, name: string): { ok: true; translation: Translation } | { ok: false; error: ParseError } {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return { ok: false, error: 'not-json' } }
  if (!Array.isArray(raw) || raw.length !== BOOK_IDS.length) return { ok: false, error: 'format' }
  const clean = (v: string) => v.replace(/\s+/g, ' ').trim()
  const books: Translation['books'] = []
  for (let i = 0; i < raw.length; i++) {
    const b = raw[i] as { name?: unknown; chapters?: unknown }
    if (typeof b?.name !== 'string' || !Array.isArray(b.chapters) || b.chapters.length === 0) return { ok: false, error: 'format' }
    const chapters: string[][] = []
    for (const ch of b.chapters) {
      if (!Array.isArray(ch) || !ch.every((v) => typeof v === 'string')) return { ok: false, error: 'format' }
      chapters.push((ch as string[]).map(clean))
    }
    books.push({ id: BOOK_IDS[i], name: b.name, chapters })
  }
  const title = name.trim() || 'My Bible'
  return { ok: true, translation: { id: `${USER_PREFIX}${crypto.randomUUID()}`, name: title, lang: '', license: 'user', books } }
}

export async function addUserBible(t: Translation): Promise<void> { await db.userBibles.put(t) }
export async function removeUserBible(id: string): Promise<void> { await db.userBibles.delete(id) }

export const userBibleInfos = async () =>
  (await db.userBibles.toArray()).map(({ id, name, lang, license }) => ({ id, name, lang, license }))

/** Live list of the user's own texts (name only; the books stay in the database). */
export const useUserBibles = () => useLiveQuery(userBibleInfos)
