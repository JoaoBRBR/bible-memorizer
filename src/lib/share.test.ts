import { describe, expect, it } from 'vitest'
import type { Translation } from './bible'
import type { Memory } from './db'
import { LONG_LINK, buildShare, canShareText, decodeShare, encodeShare, parseShared, shareFileName, sharedToMemory } from './share'

const memory: Memory = {
  id: 'm1', title: 'O Senhor é o meu pastor', translationId: 'blivre', translationName: 'Bíblia Livre (test only)', bookId: 'PSA', bookName: 'Salmos',
  createdAt: 1, updatedAt: 2, suggestionId: 'sl-23',
  chunks: [
    { id: 'c1', title: 'Nada me faltará', icon: '🐑', segments: [
      { id: 's1', kind: 'bible', bookId: 'PSA', chapter: 23, verse: 1, text: 'O Senhor é o meu pastor, nada me faltará.', original: 'O Senhor é o meu pastor, nada me faltará.', emojis: { 5: '🐑' } },
      { id: 's2', kind: 'bible', bookId: 'PSA', chapter: 23, verse: 2, text: 'Ele me faz repousar.', original: 'Ele me deita.', source: 'ARA' },
    ] },
    { id: 'c2', title: 'A casa', segments: [{ id: 's3', kind: 'bible', bookId: 'PSA', chapter: 23, verse: 6, text: 'Habitarei na casa do Senhor.', original: 'Habitarei na casa do Senhor.', emojis: { 2: '🏠' } }] },
  ],
}

const other: Translation = {
  id: 'alm1911', name: 'Almeida 1911', lang: 'pt', license: 'public-domain',
  books: [{ id: 'PSA', name: 'Salmos', chapters: [...Array.from({ length: 22 }, () => ['x']), ['O Senhor é o meu pastor; nada me faltará.', 'Deitar-me faz em verdes pastos.', 'x', 'x', 'x', 'E habitarei na casa do Senhor para sempre.']] }],
}

describe('building a share', () => {
  it('text mode carries the words, edits and emojis, and which translation they came from', () => {
    const s = buildShare(memory, 'text')
    expect(s).toMatchObject({ app: 'memorizer-share', v: 1, k: 'text', n: 'O Senhor é o meu pastor', b: 'PSA', tr: 'Bíblia Livre', tid: 'blivre' })
    expect(s.c[0]).toMatchObject({ n: 'Nada me faltará', i: '🐑' })
    expect(s.c[0].s[0]).toEqual({ c: 23, v: 1, t: 'O Senhor é o meu pastor, nada me faltará.', e: { 5: '🐑' } })
    expect(s.c[0].s[1]).toEqual({ c: 23, v: 2, t: 'Ele me faz repousar.', o: 'Ele me deita.', s: 'ARA' })
  })
  it('refs mode carries no words at all, only references and the emoji words', () => {
    const s = buildShare(memory, 'refs')
    const json = JSON.stringify(s)
    expect(json).not.toContain('pastor,')
    expect(json).not.toContain('repousar')
    expect(s.tr).toBeUndefined()
    expect(s.c[0].s[0]).toEqual({ c: 23, v: 1, a: [['pastor', '🐑']] })
    expect(s.c[0].s[1]).toEqual({ c: 23, v: 2 })
    expect(s.c[1].s[0]).toEqual({ c: 23, v: 6, a: [['casa', '🏠']] })
  })
  it('only free licences may be shared as text', () => {
    expect(canShareText('CC-BY-4.0')).toBe(true)
    expect(canShareText('public-domain')).toBe(true)
    expect(canShareText('copyrighted-local-test')).toBe(false)
    expect(canShareText('user')).toBe(false)
    expect(canShareText(undefined)).toBe(false)
  })
})

describe('what a friend gets', () => {
  it('text mode: the same memory with new ids, nothing of the sender\'s progress', () => {
    const built = sharedToMemory(buildShare(memory, 'text'), undefined, 99)!
    const m = built.memory
    expect(built.missing).toBe(0)
    expect(m).toMatchObject({ title: 'O Senhor é o meu pastor', bookName: 'Salmos', translationId: 'blivre', translationName: 'Bíblia Livre', createdAt: 99 })
    expect(m.id).not.toBe('m1')
    expect(m.suggestionId).toBeUndefined()
    const ids = m.chunks.flatMap((c) => [c.id, ...c.segments.map((s) => s.id)])
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.some((i) => ['c1', 'c2', 's1', 's2', 's3'].includes(i))).toBe(false)
    expect(m.chunks[0].segments[1]).toMatchObject({ text: 'Ele me faz repousar.', original: 'Ele me deita.', source: 'ARA' })
    expect(m.chunks[0].segments[0].emojis).toEqual({ 5: '🐑' })
  })
  it('refs mode: words from the friend\'s translation, emojis on the same words, missing verses counted', () => {
    const built = sharedToMemory(buildShare(memory, 'refs'), other)!
    const [c1, c2] = built.memory.chunks
    expect(c1.segments[0].text).toBe('O Senhor é o meu pastor; nada me faltará.')
    expect(c1.segments[0].emojis).toEqual({ 5: '🐑' }) // "pastor;" in their text is word 5 too, found by the word, not the position
    expect(c2.segments[0].text).toContain('casa')
    expect(c2.segments[0].emojis).toEqual({ 3: '🏠' })
    expect(built.memory.translationId).toBe('alm1911')
    expect(built.memory.translationName).toBe('Almeida 1911')
    const partial = sharedToMemory(buildShare(memory, 'refs'), { ...other, books: [{ ...other.books[0], chapters: [...other.books[0].chapters.slice(0, 22), ['só um']] }] })!
    expect(partial.missing).toBe(2) // verses 2 and 6 do not exist there
  })
  it('refs mode with a translation that lacks the book gives nothing', () => {
    expect(sharedToMemory(buildShare(memory, 'refs'), { ...other, books: [] })).toBeNull()
    expect(sharedToMemory(buildShare(memory, 'refs'))).toBeNull()
  })
  it('anchors only apply in their own chapter', () => {
    const multi: Memory = { ...memory, chunks: [{ id: 'c', title: 'T', segments: [
      { id: 'a', kind: 'bible', bookId: 'PSA', chapter: 23, verse: 1, text: 'pastor aqui', original: 'pastor aqui', emojis: { 0: '🐑' } },
      { id: 'b', kind: 'bible', bookId: 'PSA', chapter: 24, verse: 1, text: 'pastor ali', original: 'pastor ali' },
    ] }] }
    const tr: Translation = { ...other, books: [{ id: 'PSA', name: 'Salmos', chapters: [...Array.from({ length: 22 }, () => ['x']), ['pastor um'], ['pastor dois']] }] }
    const built = sharedToMemory(buildShare(multi, 'refs'), tr)!
    expect(built.memory.chunks[0].segments[0].emojis).toEqual({ 0: '🐑' })
    expect(built.memory.chunks[0].segments[1].emojis).toBeUndefined()
  })
})

describe('checking what arrives', () => {
  const good = () => JSON.parse(JSON.stringify(buildShare(memory, 'text')))
  it('accepts a well-formed share', () => expect(parseShared(good())).toEqual(buildShare(memory, 'text')))
  it('rejects things that are not shares', () => {
    for (const bad of [null, 'x', 42, [], {}, { ...good(), app: 'other' }, { ...good(), v: 2 }, { ...good(), k: 'both' }]) expect(parseShared(bad)).toBeNull()
  })
  it('rejects bad books, empty memories and bad verses', () => {
    expect(parseShared({ ...good(), b: 'XXX' })).toBeNull()
    expect(parseShared({ ...good(), c: [] })).toBeNull()
    expect(parseShared({ ...good(), c: [{ n: 'x', s: [] }] })).toBeNull()
    const noText = good(); delete noText.c[0].s[0].t
    expect(parseShared(noText)).toBeNull()
    const badVerse = good(); badVerse.c[0].s[0].v = 0
    expect(parseShared(badVerse)).toBeNull()
    const badEmoji = good(); badEmoji.c[0].s[0].e = { x: '🐑' }
    expect(parseShared(badEmoji)).toBeNull()
  })
  it('enforces size limits', () => {
    const long = good(); long.c[0].s[0].t = 'a'.repeat(4001)
    expect(parseShared(long)).toBeNull()
    const many = good(); many.c = Array.from({ length: 6 }, () => ({ n: 'c', s: Array.from({ length: 100 }, (_, i) => ({ c: 1, v: i + 1, t: 'x' })) }))
    expect(parseShared(many)).toBeNull() // 600 verses
    const title = good(); title.n = 'a'.repeat(201)
    expect(parseShared(title)).toBeNull()
  })
  it('keeps only known fields (nothing else rides along)', () => {
    const sneaky = good(); sneaky.evil = '<script>'; sneaky.c[0].s[0].evil = 1
    const parsed = parseShared(sneaky)!
    expect(JSON.stringify(parsed)).not.toContain('evil')
  })
})

describe('links', () => {
  it('round-trips through the compact text, in both modes', async () => {
    for (const mode of ['text', 'refs'] as const) {
      const s = buildShare(memory, mode)
      const code = await encodeShare(s)
      expect(code).toMatch(/^[zj][A-Za-z0-9_-]+$/)
      expect(await decodeShare(code)).toEqual(s)
    }
  })
  it('compresses: a long memory fits in a link', async () => {
    const verse = 'Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito, para que todo aquele que nele crê não pereça, mas tenha a vida eterna. '
    const long: Memory = { ...memory, chunks: [{ id: 'c', title: 'T', segments: Array.from({ length: 16 }, (_, i) => ({ id: `s${i}`, kind: 'bible' as const, bookId: 'PSA', chapter: 91, verse: i + 1, text: verse + i, original: verse + i })) }] }
    const code = await encodeShare(buildShare(long, 'text'))
    expect(code.length).toBeLessThan(LONG_LINK)
    expect(code.length).toBeLessThan(JSON.stringify(buildShare(long, 'text')).length / 2)
  })
  it('refuses garbage, tampering and bombs', async () => {
    expect(await decodeShare('')).toBeNull()
    expect(await decodeShare('hello')).toBeNull()
    expect(await decodeShare('zAAAA')).toBeNull()
    expect(await decodeShare('j' + btoa('{"app":"x"}'))).toBeNull()
    const bomb = await encodeShare({ ...buildShare(memory, 'text'), n: 'x' })
    expect(await decodeShare(bomb.slice(0, -3))).toBeNull() // truncated
  })
  it('names the file after the memory', () => {
    expect(shareFileName('O Senhor é o meu pastor')).toBe('O-Senhor-é-o-meu-pastor.memorizer.json')
    expect(shareFileName('???')).toBe('memory.memorizer.json')
  })
})
