import { useEffect } from 'react'

/**
 * Keep the app inside the part of the screen the keyboard leaves free.
 * Sets two CSS variables on <html>:
 *  --app-h     height of the visible area (the app container uses it, so nothing sits behind the keyboard)
 *  --kb-inset  how far the keyboard covers the bottom of the layout viewport (fixed bars use it as `bottom`)
 * Without this, mobile browsers pan and resize the page when an input gets focus, and the screen jumps.
 */
export function useViewportFit() {
  useEffect(() => {
    const vv = window.visualViewport
    const root = document.documentElement
    if (!vv) return
    const update = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      root.style.setProperty('--kb-inset', `${Math.round(inset)}px`)
      root.style.setProperty('--app-h', `${Math.round(vv.height)}px`)
      // Some browsers pan the page up to show a focused input; our layout already keeps it visible.
      if (vv.offsetTop !== 0 || window.scrollY !== 0) window.scrollTo(0, 0)
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      root.style.removeProperty('--kb-inset')
      root.style.removeProperty('--app-h')
    }
  }, [])
}

/**
 * Bring an element into view inside its scroll container without animation, only if it is hidden
 * (near the edges, or under the bottom bar). Smooth scrolling on every word is what made the page wobble.
 */
export function keepVisible(el: Element | null, bottomReserve = 110) {
  if (!el) return
  const vv = window.visualViewport
  const visibleH = vv?.height ?? window.innerHeight
  const r = el.getBoundingClientRect()
  const top = 70
  const bottom = visibleH - bottomReserve
  if (r.top >= top && r.bottom <= bottom) return
  const scroller = el.closest('main') ?? document.scrollingElement
  scroller?.scrollBy({ top: r.top - visibleH * 0.3, behavior: 'auto' })
}
