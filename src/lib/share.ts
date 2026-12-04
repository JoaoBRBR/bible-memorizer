import type { Translation } from './bible'
import { BOOK_IDS } from './bookIds'
import { newId, type Chunk, type Memory, type Segment } from './db'
import { cleanTranslationName } from './names'
import { applyAnchors, type Anchor } from './suggestions'
import { normalize } from './typing'
import { wordTokens } from './wordEmoji'

/**
 * Sharing one memory: a small JSON that a friend can open from a link or a file and add to their own
 * memories. Progress is never shared, only the memory itself.
 *  - 'text': carries the verses' words (only for translations that may be passed around)
 *  - 'refs': carries references only; the friend's app fills in the words from their own translation
 */
export type ShareMode = 'text' | 'refs'

export interface SharedSegment {
  c: number // chapter
  v: number // verse
  t?: string // text (mode text)
  o?: string // original text, when this verse was edited (mode text)
  s?: string // name of the translation an edited verse came from
  e?: Record<number, string> // emoji by word position (mode text)
  a?: [string, string][] // [word, emoji] pairs (mode refs): the emoji goes on that word in any translation
}
export interface SharedChunk { n: string; i?: string; s: SharedSegment[] }
export interface SharedMemory {
  app: 'memorizer-share'
  v: 1
  k: ShareMode
  n: string // title
  b: string // book id
  bn: string // book name
  tr?: string // translation name
  tid?: string // translation id, so a free translation stays recognisable when shared on
  c: SharedChunk[]
}

// ——— building

export function buildShare(memory: Memory, mode: ShareMode): SharedMemory {
  const chunks: SharedChunk[] = memory.chunks.map((chunk) => ({
    n: chunk.title,
    ...(chunk.icon ? { i: chunk.icon } : {}),
    s: chunk.segments.map((seg): SharedSegment => {
      const base: SharedSegment = { c: seg.chapter, v: seg.verse }
      if (mode === 'text') {
        base.t = seg.text
        if (seg.original !== seg.text) base.o = seg.original
        if (seg.source) base.s = seg.source
        if (seg.emojis && Object.keys(seg.emojis).length) base.e = seg.emojis
      } else if (seg.emojis) {
        // Word positions differ between translations, so carry the word itself.
        const tokens = wordTokens(seg.text)
        const pairs = Object.entries(seg.emojis).flatMap(([idx, emoji]): [string, string][] => {
          const tok = tokens.find((x) => x.index === Number(idx))
          return tok ? [[normalize(tok.text), emoji]] : []
        })
        if (pairs.length) base.a = pairs
      }
      return base
    }),
  }))
  return {
    app: 'memorizer-share', v: 1, k: mode, n: memory.title, b: memory.bookId, bn: memory.bookName,
    ...(mode === 'text' ? { tr: cleanTranslationName(memory.translationName), tid: memory.translationId } : {}),
    c: chunks,
  }
}

/** Translations whose text may be passed on in a link (free licences). Everything else shares references only. */
export const FREE_LICENSES = ['CC-BY-4.0', 'public-domain']
export const canShareText = (license: string | undefined) => !!license && FREE_LICENSES.includes(license)

// ——— checking what arrives (links and files come from anyone)

const LIMITS = { chunks: 150, verses: 500, text: 4000, title: 200, emoji: 16, perVerseEmojis: 300 }
const isInt = (n: unknown, min: number, max: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max
const isStr = (s: unknown, max: number): s is string => typeof s === 'string' && s.length <= max
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function parseSegment(raw: unknown, mode: ShareMode): SharedSegment | null {
  if (!isObj(raw) || !isInt(raw.c, 1, 200) || !isInt(raw.v, 1, 400)) return null
  const seg: SharedSegment = { c: raw.c, v: raw.v }
  if (mode === 'text') {
    if (!isStr(raw.t, LIMITS.text) || raw.t.trim() === '') return null
    seg.t = raw.t
    if (raw.o !== undefined) { if (!isStr(raw.o, LIMITS.text)) return null; seg.o = raw.o }
    if (raw.s !== undefined) { if (!isStr(raw.s, LIMITS.title)) return null; seg.s = raw.s }
    if (raw.e !== undefined) {
      if (!isObj(raw.e)) return null
      const e: Record<number, string> = {}
      const entries = Object.entries(raw.e)
      if (entries.length > LIMITS.perVerseEmojis) return null
      for (const [k, val] of entries) {
        if (!/^\d{1,4}$/.test(k) || !isStr(val, LIMITS.emoji) || val === '') return null
        e[Number(k)] = val
      }
      if (Object.keys(e).length) seg.e = e
    }
  } else if (raw.a !== undefined) {
    if (!Array.isArray(raw.a) || raw.a.length > LIMITS.perVerseEmojis) return null
    const a: [string, string][] = []
    for (const pair of raw.a) {
      if (!Array.isArray(pair) || pair.length !== 2 || !isStr(pair[0], 60) || !isStr(pair[1], LIMITS.emoji) || pair[1] === '') return null
      a.push([pair[0], pair[1]])
    }
    if (a.length) seg.a = a
  }
  return seg
}

/** Returns the shared memory if `raw` is a well-formed share within sensible limits, otherwise null. */
export function parseShared(raw: unknown): SharedMemory | null {
  if (!isObj(raw) || raw.app !== 'memorizer-share' || raw.v !== 1 || (raw.k !== 'text' && raw.k !== 'refs')) return null
  if (!isStr(raw.n, LIMITS.title) || !isStr(raw.bn, LIMITS.title) || typeof raw.b !== 'string' || !BOOK_IDS.includes(raw.b)) return null
  if (raw.tr !== undefined && !isStr(raw.tr, LIMITS.title)) return null
  if (raw.tid !== undefined && !isStr(raw.tid, 80)) return null
  if (!Array.isArray(raw.c) || raw.c.length === 0 || raw.c.length > LIMITS.chunks) return null
  const mode: ShareMode = raw.k
  let verses = 0
  const chunks: SharedChunk[] = []
  for (const c of raw.c) {
    if (!isObj(c) || !isStr(c.n, LIMITS.title) || !Array.isArray(c.s) || c.s.length === 0) return null
    if (c.i !== undefined && !isStr(c.i, LIMITS.emoji)) return null
    const segments: SharedSegment[] = []
    for (const s of c.s) {
      const seg = parseSegment(s, mode)
      if (!seg) return null
      segments.push(seg)
    }
    verses += segments.length
    if (verses > LIMITS.verses) return null
    chunks.push({ n: c.n, ...(c.i ? { i: c.i } : {}), s: segments })
  }
  return {
    app: 'memorizer-share', v: 1, k: mode, n: raw.n, b: raw.b, bn: raw.bn,
    ...(raw.tr ? { tr: raw.tr } : {}), ...(raw.tid ? { tid: raw.tid } : {}), c: chunks,
  }
}

// ——— turning it into a memory

export interface Built { memory: Memory; missing: number }

/**
 * The memory a friend gets. For 'refs' it needs a translation to read the words from; verses that
 * translation does not have are left out and counted in `missing`. Returns null if nothing is left.
 */
export function sharedToMemory(s: SharedMemory, translation?: Translation, now = Date.now()): Built | null {
  let missing = 0
  const book = translation?.books.find((b) => b.id === s.b)
  const chunks: Chunk[] = []
  for (const sc of s.c) {
    const segments: Segment[] = []
    for (const g of sc.s) {
      if (s.k === 'text') {
        segments.push({ id: newId(), kind: 'bible', bookId: s.b, chapter: g.c, verse: g.v, text: g.t!, original: g.o ?? g.t!, ...(g.s ? { source: g.s } : {}), ...(g.e ? { emojis: g.e } : {}) })
      } else {
        const text = book?.chapters[g.c - 1]?.[g.v - 1]
        if (text === undefined) { missing++; continue }
        segments.push({ id: newId(), kind: 'bible', bookId: s.b, chapter: g.c, verse: g.v, text, original: text })
      }
    }
    if (segments.length) chunks.push({ id: newId(), title: sc.n, ...(sc.i ? { icon: sc.i } : {}), segments })
  }
  if (!chunks.length) return null
  const finished = s.k === 'refs'
    ? applyAnchors(chunks, s.c.flatMap((sc) => sc.s.flatMap((g) => (g.a ?? []).map(([word, emoji]): Anchor => ({ chapter: g.c, verse: g.v, words: [word], emoji })))))
    : chunks
  return {
    missing,
    memory: {
      id: newId(), title: s.n, bookId: s.b, bookName: book?.name ?? s.bn, createdAt: now, updatedAt: now,
      translationId: s.k === 'text' ? s.tid ?? 'shared' : translation?.id ?? 'shared',
      translationName: s.k === 'text' ? s.tr ?? 'Shared' : cleanTranslationName(translation?.name ?? 'Shared'),
      chunks: finished,
    },
  }
}

// ——— links

const MAX_UNPACKED = 600_000 // bytes: refuses absurdly large payloads (a link is a small thing)

const toB64Url = (bytes: Uint8Array) => {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const fromB64Url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> {
  const writer = stream.writable.getWriter()
  void writer.write(bytes as Uint8Array<ArrayBuffer>).catch(() => undefined)
  void writer.close().catch(() => undefined)
  const reader = stream.readable.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) { await reader.cancel(); throw new Error('too large') }
    parts.push(value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

const canCompress = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'

/** JSON -> compact text for a link: "z" + compressed, or "j" + plain where compression is missing. */
export async function encodeShare(s: SharedMemory): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(s))
  if (canCompress()) return 'z' + toB64Url(await pipe(bytes, new CompressionStream('deflate-raw')))
  return 'j' + toB64Url(bytes)
}

/** The reverse. Returns null for anything that is not a valid share. */
export async function decodeShare(text: string): Promise<SharedMemory | null> {
  try {
    const kind = text[0]
    const packed = fromB64Url(text.slice(1))
    let bytes: Uint8Array
    if (kind === 'z') {
      if (!canCompress()) return null
      bytes = await pipe(packed, new DecompressionStream('deflate-raw'), MAX_UNPACKED)
    } else if (kind === 'j') {
      if (packed.length > MAX_UNPACKED) return null
      bytes = packed
    } else return null
    return parseShared(JSON.parse(new TextDecoder().decode(bytes)))
  } catch {
    return null
  }
}

/** Links longer than this get cut by some chat apps: suggest the file instead. */
export const LONG_LINK = 6000

export const shareFileName = (title: string) =>
  `${title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'memory'}.memorizer.json`
