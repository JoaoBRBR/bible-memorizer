export interface Book { id: string; name: string; chapters: string[][] }
export interface TranslationInfo { id: string; name: string; lang: string; license: string }
export interface Translation extends TranslationInfo { books: Book[] }
export interface Verse { n: number; text: string }

const url = (file: string) => `${import.meta.env.BASE_URL}bibles/${file}`

let indexPromise: Promise<TranslationInfo[]> | null = null
export function loadIndex(): Promise<TranslationInfo[]> {
  indexPromise ??= fetch(url('index.json')).then((r) => {
    if (!r.ok) throw new Error(`Cannot load translation index (${r.status})`)
    return r.json()
  })
  return indexPromise
}

const cache = new Map<string, Promise<Translation>>()
export function loadTranslation(id: string): Promise<Translation> {
  let p = cache.get(id)
  if (!p) {
    p = fetch(url(`${id}.json`)).then((r) => {
      if (!r.ok) throw new Error(`Cannot load translation "${id}" (${r.status})`)
      return r.json()
    })
    p.catch(() => cache.delete(id)) // allow retry after a failure
    cache.set(id, p)
  }
  return p
}

export function getBook(t: Translation, bookId: string): Book | undefined {
  return t.books.find((b) => b.id === bookId)
}

/** Verses of a chapter (1-based chapter). Verse numbers follow list position. */
export function getVerses(t: Translation, bookId: string, chapter: number): Verse[] {
  const ch = getBook(t, bookId)?.chapters[chapter - 1]
  return ch ? ch.map((text, i) => ({ n: i + 1, text })) : []
}

export const isOldTestament = (t: Translation, bookId: string) =>
  t.books.findIndex((b) => b.id === bookId) < 39
