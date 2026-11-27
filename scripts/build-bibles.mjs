// Converts raw Bible sources into our compact format under public/bibles/.
// Source format (damarals/biblias JSON): [{ abbrev, name, chapters: string[][] }] in canonical order.
// Output: { id, name, lang, license, books: [{ id, name, chapters }] } + index.json
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'

const BOOK_IDS = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ')

// Translations to build. The first group is free to redistribute (see the About screen for credits).
// `testOnly` ones are copyrighted: local dev only (data/local-test is gitignored), never deployed.
const SOURCES = [
  { id: 'blivre', name: 'Bíblia Livre', lang: 'pt', license: 'CC-BY-4.0', file: 'data/free/BLIVRE.json' },
  { id: 'alm1911', name: 'Almeida 1911', lang: 'pt', license: 'public-domain', file: 'data/free/ALM1911.json' },
  { id: 'arc', name: 'Almeida Revista e Corrigida (test only)', lang: 'pt', license: 'copyrighted-local-test', file: 'data/local-test/ARC.json', testOnly: true },
  { id: 'ara', name: 'Almeida Revista e Atualizada (test only)', lang: 'pt', license: 'copyrighted-local-test', file: 'data/local-test/ARA.json', testOnly: true },
  { id: 'nvi', name: 'Nova Versão Internacional (test only)', lang: 'pt', license: 'copyrighted-local-test', file: 'data/local-test/NVI.json', testOnly: true },
]

mkdirSync('public/bibles', { recursive: true })
const index = []
for (const s of SOURCES) {
  if (!existsSync(s.file)) { console.warn(`skip ${s.id}: ${s.file} not found`); continue }
  if (s.testOnly && process.env.CI) { console.warn(`skip ${s.id}: test-only translation in CI`); continue }
  const raw = JSON.parse(readFileSync(s.file, 'utf8'))
  if (raw.length !== 66) throw new Error(`${s.id}: expected 66 books, got ${raw.length}`)
  // Some sources have double spaces or stray spaces at the ends of verses.
  const clean = (v) => v.replace(/\s+/g, ' ').trim()
  const books = raw.map((b, i) => ({ id: BOOK_IDS[i], name: b.name, chapters: b.chapters.map((ch) => ch.map(clean)) }))
  const out = { id: s.id, name: s.name, lang: s.lang, license: s.license, books }
  writeFileSync(`public/bibles/${s.id}.json`, JSON.stringify(out))
  index.push({ id: s.id, name: s.name, lang: s.lang, license: s.license })
  console.log(`built ${s.id}`)
}
writeFileSync('public/bibles/index.json', JSON.stringify(index))
