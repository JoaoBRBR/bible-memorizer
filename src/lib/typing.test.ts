import { describe, expect, it } from 'vitest'
import { initialOf, initials, isClose, normalize, scoreTyping, tokenize, wordsPerMinute } from './typing'

const T = 'Bem-aventurados os pobres de espírito, porque deles é o Reino dos céus;'

describe('normalize & tokenize', () => {
  it('ignores case, accents and punctuation', () => expect(normalize('Espírito,')).toBe('espirito'))
  it('splits hyphens and drops pure punctuation', () => expect(tokenize('Bem-aventurados — os')).toEqual(['Bem', 'aventurados', 'os']))
})

describe('isClose', () => {
  it('allows one typo in longer words only', () => {
    expect(isClose('pobres', 'pobrez')).toBe(true)
    expect(isClose('de', 'da')).toBe(false)
    expect(isClose('pobres', 'ricos')).toBe(false)
  })
})

describe('scoreTyping', () => {
  it('scores a perfect answer 100% even with different case/punctuation', () => {
    const r = scoreTyping(T, 'bem aventurados os pobres de espirito porque deles e o reino dos ceus')
    expect(r.accuracy).toBe(1)
    expect(r.ops.every((o) => o.kind === 'correct')).toBe(true)
  })
  it('flags a near miss as close (half credit)', () => {
    const r = scoreTyping('the poor in spirit', 'the poer in spirit')
    expect(r.ops.map((o) => o.kind)).toEqual(['correct', 'close', 'correct', 'correct'])
    expect(r.accuracy).toBeCloseTo(3.5 / 4)
  })
  it('finds missing words', () => {
    const r = scoreTyping('blessed are the poor in spirit', 'blessed are the spirit')
    expect(r.missing).toBe(2)
    expect(r.ops.filter((o) => o.kind === 'missing').map((o) => o.expected)).toEqual(['poor', 'in'])
  })
  it('penalises extra words', () => {
    const r = scoreTyping('blessed are the poor', 'blessed are really the poor')
    expect(r.extra).toBe(1)
    expect(r.accuracy).toBeCloseTo(3.5 / 4)
  })
  it('marks a different word as wrong', () => {
    const r = scoreTyping('God so loved the world', 'God so hated the world')
    expect(r.ops[2].kind).toBe('wrong')
    expect(r.wrong).toBe(1)
  })
  it('handles empty input', () => {
    expect(scoreTyping('a b c', '').accuracy).toBe(0)
    expect(scoreTyping('', 'a').accuracy).toBe(0)
  })
})

describe('initials', () => {
  it('keeps first letters and trailing punctuation', () => expect(initials('Blessed are the poor, for theirs.')).toBe('B a t p, f t.'))
  it('keeps leading quotes', () => expect(initials('“Hello” world')).toBe('“H” w'))
})

describe('initialOf', () => {
  it('keeps the first letter and punctuation', () => {
    expect(initialOf('Blessed,')).toBe('B,')
    expect(initialOf('espírito;')).toBe('e;')
    expect(initialOf('“Hello”')).toBe('“H”')
  })
  it('keeps one letter per hyphenated part', () => {
    expect(initialOf('Bem-aventurados')).toBe('B-a')
    expect(initialOf('Bem-aventurados,')).toBe('B-a,')
    expect(initialOf('mãe–filha')).toBe('m–f')
  })
  it('works inside a sentence', () => expect(initials('Bem-aventurados os pobres')).toBe('B-a o p'))
  it('leaves non-words untouched', () => expect(initialOf('—')).toBe('—'))
})

describe('wordsPerMinute', () => {
  it('uses 5 chars per word', () => expect(wordsPerMinute(300, 60000)).toBe(60))
  it('is 0 for no time', () => expect(wordsPerMinute(100, 0)).toBe(0))
})
