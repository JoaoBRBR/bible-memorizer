import { forwardRef, useCallback, type MouseEvent } from 'react'
import {
  Link as RouterLink, NavLink as RouterNavLink, useLocation, useNavigate as useRouterNavigate,
  type LinkProps, type NavLinkProps, type NavigateOptions, type To,
} from 'react-router-dom'
import { noteNavigation, pathOf, planNavigation } from './navPlan'

/**
 * Drop-in replacements for the router's Link, NavLink and useNavigate. They keep the history shaped
 * as [Home, current page], so the phone's Back button goes Home and then leaves the app (see navPlan).
 */
export function useNavigate() {
  const raw = useRouterNavigate()
  const { pathname, search } = useLocation()
  return useCallback((to: To | number, options?: NavigateOptions) => {
    if (typeof to === 'number') { raw(to); return }
    const target = pathOf(to)
    noteNavigation(pathname + search, target)
    const action = planNavigation(pathname, target)
    // "Back" only works if there is an entry below; otherwise just replace this page with Home.
    if (action === 'back') {
      const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
      if (idx > 0) raw(-1)
      else raw(to, { ...options, replace: true })
    } else raw(to, action === 'replace' ? { ...options, replace: true } : options)
  }, [raw, pathname, search])
}

const plainClick = (e: MouseEvent) => !e.defaultPrevented && e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)

export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link({ to, replace, state, onClick, reloadDocument, target, ...rest }, ref) {
  const navigate = useNavigate()
  return (
    <RouterLink
      ref={ref} to={to} replace={replace} state={state} reloadDocument={reloadDocument} target={target} {...rest}
      onClick={(e) => {
        onClick?.(e)
        if (!plainClick(e) || reloadDocument || (target && target !== '_self')) return
        e.preventDefault()
        navigate(to, { replace, state })
      }}
    />
  )
})

export const NavLink = forwardRef<HTMLAnchorElement, NavLinkProps>(function NavLink({ to, replace, state, onClick, reloadDocument, target, ...rest }, ref) {
  const navigate = useNavigate()
  return (
    <RouterNavLink
      ref={ref} to={to} replace={replace} state={state} reloadDocument={reloadDocument} target={target} {...rest}
      onClick={(e) => {
        onClick?.(e)
        if (!plainClick(e) || reloadDocument || (target && target !== '_self')) return
        e.preventDefault()
        navigate(to, { replace, state })
      }}
    />
  )
})
