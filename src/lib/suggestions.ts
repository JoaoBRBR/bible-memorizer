import type { Book, Translation } from './bible'
import type { Chunk, Segment } from './db'
import { normalize } from './typing'
import { wordTokens } from './wordEmoji'

/**
 * Passages worth memorising, ready made: chunks with names and emojis, and a few emojis on key words.
 * Portuguese for now. Verse text comes from whichever translation is chosen, so emojis are tied to
 * KEYWORDS ("pastor"), not to word positions, and land on the first matching word if there is one.
 */
export interface SuggestionChunk { from: number; to: number; title: string; icon: string }
export interface Anchor {
  /** When given, the anchor only applies in that chapter (memories can span several). */
  chapter?: number
  verse: number
  /** Words that earn the emoji. Exact match, or a prefix when the pattern ends with "*". */
  words: string[]
  emoji: string
}
export interface Suggestion {
  id: string
  bookId: string
  chapter: number
  from: number
  to: number
  title: string
  /** One line about the passage. */
  about: string
  emoji: string
  chunks: SuggestionChunk[]
  anchors: Anchor[]
}

export type Level = 'easy' | 'medium' | 'hard'

export const verseCount = (s: Pick<Suggestion, 'from' | 'to'>) => s.to - s.from + 1

/** How demanding it is, by length: up to 3 verses is easy, up to 8 medium, more is hard. */
export const levelOf = (s: Pick<Suggestion, 'from' | 'to'>): Level => {
  const n = verseCount(s)
  return n <= 3 ? 'easy' : n <= 8 ? 'medium' : 'hard'
}

const S = (
  id: string, bookId: string, chapter: number, from: number, to: number, title: string, about: string, emoji: string,
  chunks: [number, number, string, string][], anchors: [number, string[], string][],
): Suggestion => ({
  id, bookId, chapter, from, to, title, about, emoji,
  chunks: chunks.map(([f, t, name, icon]) => ({ from: f, to: t, title: name, icon })),
  anchors: anchors.map(([verse, words, emoji]) => ({ verse, words, emoji })),
})

export const SUGGESTIONS: Suggestion[] = [
  // ——— short and easy
  S('jo-3-16', 'JHN', 3, 16, 16, 'O amor de Deus', 'O Evangelho em uma frase.', '💛',
    [[16, 16, 'Deus amou o mundo', '❤️']],
    [[16, ['amou'], '❤️'], [16, ['mundo'], '🌍'], [16, ['deu'], '🎁'], [16, ['cre'], '🙏'], [16, ['eterna*'], '♾️']]),
  S('pv-3-5', 'PRO', 3, 5, 6, 'Confie no Senhor', 'Confiar quando não se entende.', '🧭',
    [[5, 5, 'Confie de todo o coração', '💛'], [6, 6, 'Ele endireitará o caminho', '🛤️']],
    [[5, ['coracao'], '❤️'], [5, ['entendimento'], '🧠'], [6, ['caminhos'], '🛤️']]),
  S('is-41-10', 'ISA', 41, 10, 10, 'Não temas', 'Deus está com você.', '🛡️',
    [[10, 10, 'Eu sou contigo', '🤝']],
    [[10, ['fortalec*', 'esforc*'], '💪'], [10, ['ajud*'], '🤝'], [10, ['destra', 'dextra', 'mao'], '✋']]),
  S('jr-29-11', 'JER', 29, 11, 11, 'Planos de paz', 'Deus tem pensamentos de paz para você.', '🌅',
    [[11, 11, 'Pensamentos de paz', '🕊️']],
    [[11, ['pensamentos'], '💭'], [11, ['paz'], '🕊️'], [11, ['esper*'], '⭐']]),
  S('js-1-9', 'JOS', 1, 9, 9, 'Seja forte e corajoso', 'Coragem porque Deus vai com você.', '💪',
    [[9, 9, 'Não temas, o Senhor é contigo', '🦁']],
    [[9, ['esfor*', 'forte'], '💪'], [9, ['contigo', 'comtigo'], '🤝'], [9, ['andares', 'fores'], '🚶']]),
  S('rm-12-1', 'ROM', 12, 1, 2, 'Viver para Deus', 'Oferecer a vida e renovar a mente.', '🔄',
    [[1, 1, 'Oferecer a vida a Deus', '🎁'], [2, 2, 'Mente renovada', '🧠']],
    [[1, ['sacrificio'], '🐑'], [1, ['corpos'], '🙌'], [2, ['mente', 'mental*', 'entendimento'], '🧠'], [2, ['renova*'], '🔄']]),
  S('gl-5-22', 'GAL', 5, 22, 23, 'O fruto do Espírito', 'Como é uma vida guiada pelo Espírito.', '🍇',
    [[22, 23, 'Amor, alegria e paz', '🍇']],
    [[22, ['amor', 'caridade'], '❤️'], [22, ['gozo', 'alegria'], '😊'], [22, ['paz'], '🕊️'], [22, ['bondade'], '🌟'], [22, ['mansidao', 'fidelidade'], '🐑']]),

  // ——— a few verses to a short psalm
  S('sl-23', 'PSA', 23, 1, 6, 'O Senhor é o meu pastor', 'O salmo mais conhecido: cuidado, perigo e casa.', '🐑',
    [[1, 3, 'Nada me faltará', '🐑'], [4, 4, 'Contigo no vale escuro', '🌑'], [5, 6, 'A mesa e a casa do Senhor', '🏠']],
    [[1, ['pastor'], '🐑'], [2, ['pasto*', 'pastos'], '🌿'], [2, ['aguas'], '💧'], [4, ['vale', 'valle'], '🌑'], [5, ['mesa'], '🍽️'], [6, ['casa'], '🏠']]),
  S('sl-1', 'PSA', 1, 1, 6, 'Os dois caminhos', 'A árvore plantada junto à água, e a palha.', '🌳',
    [[1, 3, 'Feliz o que ama a lei', '🌳'], [4, 6, 'Os ímpios são como a palha', '🍂']],
    [[2, ['lei'], '📖'], [3, ['arvore'], '🌳'], [3, ['aguas', 'ribeiros'], '💧'], [4, ['palha', 'moinha'], '🍂'], [6, ['caminho'], '🛤️']]),
  S('sl-100', 'PSA', 100, 1, 5, 'Entrai com ação de graças', 'Um salmo de louvor, curto e alegre.', '🎵',
    [[1, 2, 'Cantai com alegria', '🎵'], [3, 5, 'O Senhor é bom', '✨']],
    [[3, ['ovelhas'], '🐑'], [4, ['portas'], '🚪'], [4, ['atrios', 'patios'], '🏛️'], [5, ['miseric*', 'bondade'], '💛']]),
  S('sl-121', 'PSA', 121, 1, 8, 'O meu socorro vem do Senhor', 'Deus guarda você de dia e de noite.', '⛰️',
    [[1, 4, 'De onde vem o meu socorro?', '⛰️'], [5, 8, 'O Senhor é quem te guarda', '🛡️']],
    [[1, ['montes'], '⛰️'], [4, ['dormit*', 'dormira'], '😴'], [6, ['sol'], '☀️'], [6, ['lua'], '🌙'], [8, ['entrada'], '🚪']]),
  S('mt-6-9', 'MAT', 6, 9, 13, 'O Pai Nosso', 'A oração que Jesus ensinou.', '🙏',
    [[9, 10, 'Santificado seja o teu nome', '🙏'], [11, 11, 'O pão de cada dia', '🍞'], [12, 13, 'Perdão e livramento', '🕊️']],
    [[9, ['ceus'], '☁️'], [9, ['pai', 'pae'], '👨‍👧'], [10, ['reino'], '👑'], [11, ['pao'], '🍞'], [12, ['divida*'], '📜'], [13, ['tentac*'], '⚠️']]),
  S('fp-4-4', 'PHP', 4, 4, 9, 'Alegria e paz', 'Não andeis ansiosos: orai e agradecei.', '😊',
    [[4, 7, 'Alegrai-vos, sem ansiedade', '😊'], [8, 9, 'No que pensar', '💭']],
    [[4, ['alegra*', 'regozij*'], '😊'], [6, ['ansios*', 'solicit*'], '😰'], [6, ['orac*'], '🙏'], [7, ['paz'], '🕊️'], [8, ['verdadeiro*', 'verdade'], '✅']]),
  S('is-40-28', 'ISA', 40, 28, 31, 'Asas como as águias', 'Quem espera no Senhor renova as forças.', '🦅',
    [[28, 29, 'Deus que nunca se cansa', '💪'], [30, 31, 'Asas como as águias', '🦅']],
    [[28, ['criador', 'creador'], '🌍'], [31, ['aguias'], '🦅'], [31, ['correrao'], '🏃'], [31, ['andarao', 'caminharao'], '🚶'], [31, ['esperam', 'confiam'], '⏳']]),

  // ——— longer passages: weeks of work
  S('sl-91', 'PSA', 91, 1, 16, 'O abrigo do Altíssimo', 'Proteção e confiança em tempos de medo.', '🏰',
    [[1, 2, 'Abrigo no Altíssimo', '🏰'], [3, 8, 'Sem medo do perigo', '🛡️'], [9, 13, 'Os anjos te guardam', '👼'], [14, 16, 'Eu o livrarei', '🕊️']],
    [[1, ['sombra'], '☁️'], [2, ['fortaleza', 'refugio'], '🏰'], [4, ['penas', 'pennas'], '🪶'], [5, ['noite'], '🌙'], [5, ['flecha*', 'setta'], '🏹'], [11, ['anjos'], '👼'], [12, ['maos'], '🤲'], [12, ['pedra'], '🪨'], [13, ['leao'], '🦁']]),
  S('jo-1-1', 'JHN', 1, 1, 14, 'No princípio era o Verbo', 'Quem é Jesus, a Palavra e a Luz.', '📖',
    [[1, 5, 'O Verbo e a luz', '📖'], [6, 9, 'João, testemunha da luz', '🕯️'], [10, 13, 'O mundo não o recebeu', '🚪'], [14, 14, 'O Verbo se fez carne', '❤️']],
    [[1, ['verbo', 'palavra'], '📖'], [1, ['principio'], '🌅'], [4, ['vida'], '🌱'], [4, ['luz'], '💡'], [5, ['trevas'], '🌑'], [14, ['habitou', 'habit*'], '🏠'], [14, ['gloria'], '✨']]),
  S('1co-13', '1CO', 13, 1, 13, 'O amor', 'O caminho mais excelente.', '💛',
    [[1, 3, 'Sem amor, nada sou', '🔔'], [4, 7, 'Como é o amor', '💛'], [8, 12, 'O amor nunca acaba', '♾️'], [13, 13, 'Fé, esperança e amor', '🌟']],
    [[1, ['bronze', 'metal'], '🔔'], [4, ['pacient*', 'soffred*'], '⏳'], [11, ['menin*'], '🧒'], [12, ['espelho'], '🪞'], [13, ['esperanca'], '⚓'], [13, ['amor', 'caridade'], '❤️']]),
  S('mt-5-3', 'MAT', 5, 3, 12, 'As bem-aventuranças', 'O Sermão do Monte começa assim.', '⛰️',
    [[3, 5, 'Pobres, aflitos e mansos', '🙏'], [6, 8, 'Justiça, misericórdia e pureza', '💧'], [9, 12, 'Paz e perseguição', '🕊️']],
    [[3, ['reino'], '👑'], [4, ['consolad*'], '🤗'], [5, ['terra'], '🌍'], [6, ['fome'], '🍞'], [6, ['sede'], '💧'], [9, ['pacificadores', 'pacificos'], '🕊️'], [12, ['galard*', 'recompensa'], '🎁']]),
  S('ef-6-10', 'EPH', 6, 10, 18, 'A armadura de Deus', 'Como ficar firme no Senhor.', '🛡️',
    [[10, 13, 'Fortes no Senhor', '🏰'], [14, 17, 'A armadura de Deus', '🛡️'], [18, 18, 'Orar em todo tempo', '🙏']],
    [[14, ['verdade'], '✅'], [14, ['coura*'], '🦺'], [15, ['calcad*'], '👟'], [16, ['escudo'], '🛡️'], [17, ['capacete'], '⛑️'], [17, ['espada'], '🗡️'], [18, ['oracao'], '🙏']]),
  S('rm-8-31', 'ROM', 8, 31, 39, 'Ninguém nos separa do amor de Deus', 'Mais que vencedores por aquele que nos amou.', '💞',
    [[31, 32, 'Se Deus é por nós', '🤝'], [33, 34, 'Quem nos acusará?', '⚖️'], [35, 37, 'Mais que vencedores', '🏆'], [38, 39, 'Nada nos separará', '💞']],
    [[32, ['filho'], '👦'], [35, ['tribula*', 'afli*'], '🌧️'], [35, ['espada'], '🗡️'], [37, ['vencedor*'], '🏆'], [38, ['anjos'], '👼'], [39, ['altura'], '⛰️'], [39, ['profund*'], '🌊']]),
]

export const suggestionById = (id: string) => SUGGESTIONS.find((s) => s.id === id)

export const LEVELS: Level[] = ['easy', 'medium', 'hard']
export const suggestionsOf = (level: Level) => SUGGESTIONS.filter((s) => levelOf(s) === level)

// ——— matching emojis to words

const matches = (word: string, pattern: string) => {
  const w = normalize(word)
  return pattern.endsWith('*') ? w.startsWith(normalize(pattern.slice(0, -1))) : w === normalize(pattern)
}

/** Put each anchor's emoji on the first word of its verse that matches, never twice on one word. */
export function applyAnchors(chunks: Chunk[], anchors: Anchor[]): Chunk[] {
  return chunks.map((c) => ({
    ...c,
    segments: c.segments.map((seg) => {
      const emojis: Record<number, string> = {}
      const tokens = wordTokens(seg.text)
      for (const a of anchors.filter((x) => x.verse === seg.verse && (x.chapter === undefined || x.chapter === seg.chapter))) {
        const hit = tokens.find((t) => t.index !== null && emojis[t.index] === undefined && a.words.some((p) => matches(t.text, p)))
        if (hit && hit.index !== null) emojis[hit.index] = a.emoji
      }
      return Object.keys(emojis).length ? { ...seg, emojis } : seg
    }),
  }))
}

/** The suggestion as chunks of the chosen translation (preview, or the starting point of a new memory). */
export function suggestionChunks(s: Suggestion, t: Translation, newId: () => string): { book: Book; chunks: Chunk[] } | null {
  const book = t.books.find((b) => b.id === s.bookId)
  const verses = book?.chapters[s.chapter - 1]
  if (!book || !verses) return null
  const seg = (verse: number): Segment | null => {
    const text = verses[verse - 1]
    return text === undefined ? null : { id: newId(), kind: 'bible', bookId: s.bookId, chapter: s.chapter, verse, text, original: text }
  }
  const chunks = s.chunks.flatMap((c): Chunk[] => {
    const segments = Array.from({ length: c.to - c.from + 1 }, (_, i) => seg(c.from + i)).filter((x): x is Segment => x !== null)
    return segments.length ? [{ id: newId(), title: c.title, icon: c.icon, segments }] : []
  })
  return chunks.length ? { book, chunks: applyAnchors(chunks, s.anchors) } : null
}
