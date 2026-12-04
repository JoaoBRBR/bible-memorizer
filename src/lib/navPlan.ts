/**
 * How the phone's Back button should behave: from any page it goes to Home, and from Home it leaves
 * the app. So the history is kept as [Home] or [Home, current page]: pages replace each other instead
 * of piling up, and "going home" steps back onto the Home entry instead of stacking another one.
 */

export const pathOf = (to: string | { pathname?: string }) => (typeof to === 'string' ? to : to.pathname ?? '').split(/[?#]/)[0]

export const isHome = (path: string) => path === '' || path === '/'

export type NavAction = 'push' | 'replace' | 'back'

export function planNavigation(fromPath: string, toPath: string): NavAction {
  if (isHome(fromPath)) return isHome(toPath) ? 'replace' : 'push' // pages open on top of Home
  return isHome(toPath) ? 'back' : 'replace' // page to page keeps Home right below; to Home steps back onto it
}

// ——— where a game session was started from, so closing it brings you back there

const SESSION = /^(\/memory\/[^/]+\/(type|letters|fade|order|choose|next|recite|cards|blur|verses|exam|chunks)(\/|$)|\/weak$)/
/** Game pages (including the weak-spots session), and the "daily goal reached" screen between games. */
export const isSessionPath = (path: string) => SESSION.test(path) || path === '/done'

let origin: string | null = null

/** Call on every navigation: remembers the page a game session started from, forgets it once you leave games. */
export function noteNavigation(fromFull: string, toPath: string) {
  if (!isSessionPath(toPath)) origin = null
  else if (!isSessionPath(pathOf(fromFull))) origin = fromFull
}

/** Where "close" and "done" lead: the page the session started from, or the memory itself. */
export const exitTarget = (memoryId: string) => origin ?? `/memory/${memoryId}`

export const forgetOrigin = () => { origin = null } // for tests

// ——— the first page of a visit

const KEY = 'memorizer-history-ready'

/**
 * Opened straight onto some page (a bookmark, an installed app resuming)? Put Home beneath it, so Back
 * still leads Home. Done once per visit, before the router starts, and not again when the page reloads.
 */
export function normalizeStartHistory(win: Pick<Window, 'sessionStorage' | 'location' | 'history'> = window): boolean {
  try {
    if (win.sessionStorage.getItem(KEY)) return false
    win.sessionStorage.setItem(KEY, '1')
  } catch {
    return false
  }
  const hash = win.location.hash
  if (isHome(hash.replace(/^#/, '').split(/[?]/)[0])) return false
  win.history.replaceState({ idx: 0, key: 'home', usr: null }, '', '#/')
  win.history.pushState({ idx: 1, key: 'start', usr: null }, '', hash)
  return true
}
