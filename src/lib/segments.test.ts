import { describe, expect, it } from 'vitest'
import { segmentScoresFromOps, uniformScores } from './segments'
import { scoreTyping } from './typing'

const segs = [
  { id: 'a', text: 'Blessed are the poor' },
  { id: 'b', text: 'Blessed are the meek' },
]
const full = segs.map((s) => s.text).join(' ')

describe('segmentScoresFromOps', () => {
  it('scores each verse separately', () => {
    // second verse wrong in its last word
    const r = scoreTyping(full, 'blessed are the poor blessed are the rich')
    expect(segmentScoresFromOps(r.ops, segs)).toEqual([{ segId: 'a', score: 1 }, { segId: 'b', score: 0.75 }])
  })
  it('gives 0 to a verse that was skipped entirely', () => {
    const r = scoreTyping(full, 'blessed are the poor')
    const s = segmentScoresFromOps(r.ops, segs)
    expect(s[0].score).toBe(1)
    expect(s[1].score).toBe(0)
  })
  it('half credit for a typo, and ignores extra words', () => {
    const r = scoreTyping(full, 'blessed are the poer really blessed are the meek')
    const s = segmentScoresFromOps(r.ops, segs)
    expect(s[0].score).toBe(0.875)
    expect(s[1].score).toBe(1)
  })
  it('handles an empty answer', () => {
    expect(segmentScoresFromOps(scoreTyping(full, '').ops, segs).map((x) => x.score)).toEqual([0, 0])
  })
})

describe('uniformScores', () => {
  it('copies one score to all verses', () => expect(uniformScores(segs, 0.6).map((s) => s.score)).toEqual([0.6, 0.6]))
})
