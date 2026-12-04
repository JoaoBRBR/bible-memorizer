import { beforeEach, describe, expect, it } from 'vitest'
import { forgetView, forgetViews, getView, saveView, showPath } from './viewState'

beforeEach(forgetViews)

describe('view state', () => {
  it('remembers the tab and scroll of each memory separately', () => {
    saveView('a', { tab: 'details', scroll: 420 })
    saveView('b', { tab: 'read' })
    expect(getView('a')).toEqual({ tab: 'details', scroll: 420 })
    expect(getView('b')).toEqual({ tab: 'read', scroll: 0 })
    expect(getView('c')).toBeUndefined()
  })
  it('updating the scroll keeps the tab, and a new tab keeps what you pass', () => {
    saveView('a', { tab: 'details', scroll: 100 })
    saveView('a', { scroll: 250 })
    expect(getView('a')).toEqual({ tab: 'details', scroll: 250 })
    saveView('a', { tab: 'path', scroll: 0 })
    expect(getView('a')).toEqual({ tab: 'path', scroll: 0 })
  })
  it('forgetView clears one memory only', () => {
    saveView('a', { tab: 'read', scroll: 5 })
    saveView('b', { tab: 'details', scroll: 9 })
    forgetView('a')
    expect(getView('a')).toBeUndefined()
    expect(getView('b')).toEqual({ tab: 'details', scroll: 9 })
  })
  it('showPath resets to the Path from the top', () => {
    saveView('a', { tab: 'details', scroll: 900 })
    showPath('a')
    expect(getView('a')).toEqual({ tab: 'path', scroll: 0 })
  })
})
