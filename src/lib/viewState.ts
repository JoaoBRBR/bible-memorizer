export type MemoryTab = 'path' | 'details' | 'read'

interface ViewState { tab: MemoryTab; scroll: number }

const states = new Map<string, ViewState>()

/** Which tab of a memory was open, and how far it was scrolled, the last time you looked. */
export const getView = (memoryId: string): ViewState | undefined => states.get(memoryId)

export const saveView = (memoryId: string, patch: Partial<ViewState>) =>
  void states.set(memoryId, { tab: 'path', scroll: 0, ...states.get(memoryId), ...patch })

/** Next time this memory opens, show the Path from the top (for the "Path" buttons). */
export const showPath = (memoryId: string) => void states.set(memoryId, { tab: 'path', scroll: 0 })

export const forgetView = (memoryId: string) => void states.delete(memoryId)

export const forgetViews = () => states.clear() // for tests

/**
 * Scroll `el` to `target`, retrying while the page is still filling in (the content is not as tall as
 * it will be until the data has loaded). Stops once it is there, after `ms`, or as soon as the user
 * scrolls by themselves. Returns a function that cancels it.
 */
export function restoreScroll(el: Element, target: number, ms = 1500, onDone?: () => void): () => void {
  const start = performance.now()
  let frame = 0
  let finished = false
  const stop = () => {
    cancelAnimationFrame(frame)
    if (!finished) { finished = true; onDone?.() }
    el.removeEventListener('touchstart', stop)
    el.removeEventListener('wheel', stop)
    el.removeEventListener('keydown', stop)
  }
  const step = () => {
    el.scrollTop = target
    if (Math.abs(el.scrollTop - target) <= 1 || performance.now() - start > ms) { stop(); return }
    frame = requestAnimationFrame(step)
  }
  el.addEventListener('touchstart', stop, { passive: true })
  el.addEventListener('wheel', stop, { passive: true })
  el.addEventListener('keydown', stop)
  step()
  return stop
}
