import type { Translation } from './bible'
import { db, newId, type Memory } from './db'
import { cleanTranslationName } from './names'
import { suggestionChunks, type Suggestion } from './suggestions'

/** Turn a suggestion into a real memory (chunks, names, emojis) from the chosen translation. */
export async function addSuggestion(s: Suggestion, t: Translation): Promise<string> {
  const built = suggestionChunks(s, t, newId)
  if (!built) throw new Error(`${t.name} does not have this passage`)
  const now = Date.now()
  const memory: Memory = {
    id: newId(), title: s.title, translationId: t.id, translationName: cleanTranslationName(t.name),
    bookId: built.book.id, bookName: built.book.name, createdAt: now, updatedAt: now, chunks: built.chunks, suggestionId: s.id,
  }
  await db.memories.add(memory)
  return memory.id
}

/** "Salmos 91:1–16" */
export const suggestionRef = (s: Suggestion, bookName: string) =>
  `${bookName} ${s.chapter}:${s.from}${s.to > s.from ? `–${s.to}` : ''}`
