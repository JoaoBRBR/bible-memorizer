import { describe, expect, it } from 'vitest'
import { SOUNDS, endSound, playSound } from './sound'
import { useSettings } from '../store'

describe('sounds', () => {
  it('every effect is a few short, audible notes', () => {
    for (const [name, s] of Object.entries(SOUNDS)) {
      expect(s.notes.length, name).toBeGreaterThan(0)
      for (const [freq, start, len] of s.notes) {
        expect(freq).toBeGreaterThan(80)
        expect(freq).toBeLessThan(4000)
        expect(start).toBeGreaterThanOrEqual(0)
        expect(len).toBeGreaterThan(0.03)
        expect(start + len, name).toBeLessThan(2) // never a long drone
      }
    }
  })
  it('picks the tune for the end of a game', () => {
    expect(endSound(true)).toBe('win')
    expect(endSound(false)).toBe('lose')
    expect(endSound(true, true)).toBe('levelup')
    expect(endSound(true, false, true)).toBe('trophy')
  })
  it('stays silent when sound is off, and never throws without audio support', () => {
    useSettings.setState({ soundOn: false })
    expect(() => playSound('win')).not.toThrow()
    useSettings.setState({ soundOn: true })
    expect(() => playSound('win')).not.toThrow() // no AudioContext in node: does nothing
  })
})
