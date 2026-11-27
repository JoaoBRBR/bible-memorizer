import { useEffect, useState, type ReactNode } from 'react'
import { useSettings } from '../store'

/** Show each game's instructions the first few times, then get out of the way. */
export const TIP_VIEWS = 5

export default function Tip({ id, children, className = '' }: { id: string; children: ReactNode; className?: string }) {
  // Decide once, when the page opens, so the text doesn't vanish mid-game on the fifth view.
  const [show] = useState(() => (useSettings.getState().tipViews[id] ?? 0) < TIP_VIEWS)
  const bump = useSettings((s) => s.bumpTip)
  useEffect(() => { if (show) bump(id) }, [show, bump, id])
  return show ? <p className={`text-sm text-muted ${className}`}>{children}</p> : null
}
