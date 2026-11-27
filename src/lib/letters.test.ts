import { describe, expect, it } from 'vitest'
import { lettersScore } from './letters'

describe('lettersScore', () => {
  it('is 1 with no peeks', () => expect(lettersScore(20, 0)).toBe(1))
  it('drops per peek', () => expect(lettersScore(20, 5)).toBe(0.75))
  it('is 0 when everything was revealed', () => expect(lettersScore(4, 4)).toBe(0))
  it('never goes negative or divides by zero', () => {
    expect(lettersScore(4, 9)).toBe(0)
    expect(lettersScore(0, 0)).toBe(0)
  })
})
