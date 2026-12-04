import { beforeEach, describe, expect, it } from 'vitest'
import { exitTarget, forgetOrigin, isHome, isSessionPath, noteNavigation, normalizeStartHistory, pathOf, planNavigation } from './navPlan'

describe('planNavigation', () => {
  it('pages open on top of Home', () => expect(planNavigation('/', '/memories')).toBe('push'))
  it('page to page replaces, so Back still leads Home', () => {
    expect(planNavigation('/memories', '/memory/m1')).toBe('replace')
    expect(planNavigation('/memory/m1', '/memory/m1/order/c1?coach=1')).toBe('replace')
    expect(planNavigation('/bible', '/bible/MAT/5')).toBe('replace')
  })
  it('going home steps back onto the Home entry', () => {
    expect(planNavigation('/memories', '/')).toBe('back')
    expect(planNavigation('/memory/m1/order/c1', '/')).toBe('back')
  })
  it('Home to Home does not stack', () => expect(planNavigation('/', '/')).toBe('replace'))
})

describe('paths', () => {
  it('reads the path of a target', () => {
    expect(pathOf('/memory/m1/exam?practice=spots')).toBe('/memory/m1/exam')
    expect(pathOf({ pathname: '/done' })).toBe('/done')
    expect(isHome('/')).toBe(true)
    expect(isHome('/memories')).toBe(false)
  })
  it('knows which pages are a game session', () => {
    for (const p of ['/memory/m1/order/c1', '/memory/m1/choose/c1', '/memory/m1/fade/c1/letters', '/memory/m1/exam', '/memory/m1/chunks', '/memory/m1/next/c1', '/weak', '/done']) expect(isSessionPath(p), p).toBe(true)
    for (const p of ['/', '/memories', '/memory/m1', '/bible/MAT', '/ideas']) expect(isSessionPath(p), p).toBe(false)
  })
})

describe('where a game session started', () => {
  beforeEach(forgetOrigin)
  it('closing leads back to the page the session started from, even across several games', () => {
    noteNavigation('/memory/m1', '/memory/m1/order/c1?coach=1')
    noteNavigation('/memory/m1/order/c1?coach=1', '/memory/m1/letters/c1?coach=1') // Continue: still the same session
    noteNavigation('/memory/m1/letters/c1?coach=1', '/done?m=m1')
    noteNavigation('/done?m=m1', '/memory/m1/blur/c1?coach=1')
    expect(exitTarget('m1')).toBe('/memory/m1')
  })
  it('started from Home: closing leads Home', () => {
    noteNavigation('/', '/memory/m1/order/c1?coach=1')
    expect(exitTarget('m1')).toBe('/')
  })
  it('forgets it once you leave the games, and falls back to the memory', () => {
    noteNavigation('/memory/m1', '/memory/m1/order/c1')
    noteNavigation('/memory/m1/order/c1', '/memory/m1')
    expect(exitTarget('m1')).toBe('/memory/m1')
    noteNavigation('/', '/memory/m2/exam?practice=all')
    noteNavigation('/memory/m2/exam?practice=all', '/memories')
    expect(exitTarget('m2')).toBe('/memory/m2')
  })
})

describe('normalizeStartHistory', () => {
  const fake = (hash: string, seen = false) => {
    const calls: string[] = []
    const store = new Map<string, string>(seen ? [['memorizer-history-ready', '1']] : [])
    return {
      calls,
      win: {
        sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
        location: { hash },
        history: {
          replaceState: (_s: unknown, _t: string, url: string) => void calls.push(`replace ${url}`),
          pushState: (_s: unknown, _t: string, url: string) => void calls.push(`push ${url}`),
        },
      } as unknown as Window,
    }
  }
  it('puts Home beneath a page opened directly', () => {
    const { calls, win } = fake('#/memory/m1')
    expect(normalizeStartHistory(win)).toBe(true)
    expect(calls).toEqual(['replace #/', 'push #/memory/m1'])
  })
  it('keeps the query of that page', () => {
    const { calls, win } = fake('#/memory/m1/exam?practice=spots')
    normalizeStartHistory(win)
    expect(calls[1]).toBe('push #/memory/m1/exam?practice=spots')
  })
  it('does nothing when opened on Home, or with an empty hash', () => {
    for (const h of ['', '#', '#/', '#/?x=1']) {
      const { calls, win } = fake(h)
      expect(normalizeStartHistory(win), h).toBe(false)
      expect(calls).toEqual([])
    }
  })
  it('does it once per visit (a reload must not add another Home)', () => {
    const { calls, win } = fake('#/memory/m1', true)
    expect(normalizeStartHistory(win)).toBe(false)
    expect(calls).toEqual([])
  })
})
