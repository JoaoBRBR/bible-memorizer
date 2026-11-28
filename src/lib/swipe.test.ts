import { describe, expect, it } from 'vitest'
import { swipeDirection, tabAfterSwipe } from './swipe'

describe('swipeDirection', () => {
  it('needs a clear sideways move', () => {
    expect(swipeDirection(-120, 10)).toBe('left')
    expect(swipeDirection(120, -10)).toBe('right')
    expect(swipeDirection(-40, 0)).toBeNull() // too short
    expect(swipeDirection(-120, 100)).toBeNull() // diagonal / scrolling
    expect(swipeDirection(0, 200)).toBeNull()
  })
})

describe('tabAfterSwipe', () => {
  const tabs = ['path', 'details', 'read'] as const
  it('left goes to the next tab, right to the previous', () => {
    expect(tabAfterSwipe(tabs, 'path', 'left')).toBe('details')
    expect(tabAfterSwipe(tabs, 'details', 'left')).toBe('read')
    expect(tabAfterSwipe(tabs, 'details', 'right')).toBe('path')
  })
  it('stops at the ends', () => {
    expect(tabAfterSwipe(tabs, 'path', 'right')).toBeNull()
    expect(tabAfterSwipe(tabs, 'read', 'left')).toBeNull()
  })
})
