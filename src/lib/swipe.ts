import { useRef, type TouchEvent } from 'react'

/** What a finished touch means: 'left' / 'right' for a clear sideways swipe, otherwise null. */
export function swipeDirection(dx: number, dy: number, minDistance = 70): 'left' | 'right' | null {
  if (Math.abs(dx) < minDistance) return null
  if (Math.abs(dy) > Math.abs(dx) * 0.5) return null // mostly vertical: the user is scrolling
  return dx < 0 ? 'left' : 'right'
}

/** The tab a swipe leads to: swiping left goes to the next tab, right to the previous. Stops at the ends. */
export function tabAfterSwipe<T>(tabs: readonly T[], current: T, dir: 'left' | 'right'): T | null {
  const i = tabs.indexOf(current)
  const next = dir === 'left' ? i + 1 : i - 1
  return i < 0 || next < 0 || next >= tabs.length ? null : tabs[next]
}

/** Touch handlers for a container: calls back on a sideways swipe, except inside dialogs and form fields. */
export function useSwipe(onSwipe: (dir: 'left' | 'right') => void, enabled = true) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const skip = (el: EventTarget | null) => el instanceof Element && !!el.closest('[role="dialog"], input, textarea, select, [data-no-swipe]')
  return {
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0]
      start.current = enabled && e.touches.length === 1 && !skip(e.target) ? { x: t.clientX, y: t.clientY } : null
    },
    onTouchEnd: (e: TouchEvent) => {
      const s = start.current
      start.current = null
      if (!s) return
      const t = e.changedTouches[0]
      const dir = swipeDirection(t.clientX - s.x, t.clientY - s.y)
      if (dir) onSwipe(dir)
    },
    onTouchCancel: () => { start.current = null },
  }
}
