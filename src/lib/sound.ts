import { useEffect } from 'react'
import { useSettings } from '../store'

export type Sound = 'tick' | 'correct' | 'wrong' | 'win' | 'lose' | 'levelup' | 'goal' | 'trophy'

/** [frequency Hz, start s, length s, wave] */
type Note = [number, number, number, OscillatorType?]

const C5 = 523.25, D5 = 587.33, E5 = 659.25, G5 = 783.99, A5 = 880, C6 = 1046.5, E6 = 1318.5, G6 = 1568

/** Each effect is a few short notes, made on the spot: no sound files to load or license. */
export const SOUNDS: Record<Sound, { notes: Note[]; gain: number }> = {
  tick: { notes: [[E6, 0, 0.05, 'sine']], gain: 0.5 },
  correct: { notes: [[C5, 0, 0.1], [E5, 0.09, 0.16]], gain: 0.9 },
  wrong: { notes: [[196, 0, 0.12, 'triangle'], [147, 0.1, 0.2, 'triangle']], gain: 1 },
  win: { notes: [[C5, 0, 0.12], [E5, 0.11, 0.12], [G5, 0.22, 0.12], [C6, 0.33, 0.32]], gain: 0.9 },
  lose: { notes: [[G5, 0, 0.16, 'triangle'], [E5, 0.15, 0.28, 'triangle']], gain: 0.8 },
  levelup: { notes: [[C5, 0, 0.09], [E5, 0.08, 0.09], [G5, 0.16, 0.09], [C6, 0.24, 0.09], [E6, 0.32, 0.09], [G6, 0.4, 0.4]], gain: 0.9 },
  goal: { notes: [[G5, 0, 0.14], [G5, 0.16, 0.14], [G5, 0.32, 0.14], [C6, 0.48, 0.5]], gain: 0.9 },
  trophy: { notes: [[C5, 0, 0.14], [E5, 0.14, 0.14], [G5, 0.28, 0.14], [C6, 0.42, 0.2], [A5, 0.62, 0.14], [C6, 0.76, 0.14], [E6, 0.9, 0.6]], gain: 0.9 },
}

let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  ctx ??= new Ctor()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** Browsers only allow sound after a tap: call this from a tap (it does nothing else). */
export const unlockAudio = () => { audio() }

export const soundIsOn = () => useSettings.getState().soundOn

export function playSound(kind: Sound): void {
  if (!soundIsOn()) return
  const c = audio()
  if (!c) return
  const { notes, gain } = SOUNDS[kind]
  const master = c.createGain()
  master.gain.value = 0.16 * gain // one fixed, modest volume
  master.connect(c.destination)
  const t0 = c.currentTime + 0.01
  for (const [freq, start, len, wave = 'sine'] of notes) {
    const osc = c.createOscillator()
    const env = c.createGain()
    osc.type = wave
    osc.frequency.value = freq
    // quick attack, smooth fade: no clicks
    env.gain.setValueAtTime(0.0001, t0 + start)
    env.gain.exponentialRampToValueAtTime(1, t0 + start + 0.012)
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + start + len)
    osc.connect(env).connect(master)
    osc.start(t0 + start)
    osc.stop(t0 + start + len + 0.02)
  }
}

/** Which effect ends a game. */
export const endSound = (passed: boolean, levelUp = false, trophy = false): Sound =>
  trophy ? 'trophy' : levelUp ? 'levelup' : passed ? 'win' : 'lose'

/** Render this when a game ends: it plays the right tune once. */
export function EndSound({ passed, levelUp = false, trophy = false }: { passed: boolean; levelUp?: boolean; trophy?: boolean }) {
  useEffect(() => { playSound(endSound(passed, levelUp, trophy)) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

/** Unlock audio on the first tap anywhere. */
export function useUnlockAudio() {
  useEffect(() => {
    const on = () => unlockAudio()
    window.addEventListener('pointerdown', on, { once: true })
    window.addEventListener('keydown', on, { once: true })
    return () => { window.removeEventListener('pointerdown', on); window.removeEventListener('keydown', on) }
  }, [])
}
