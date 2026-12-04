import { useLocation } from 'react-router-dom'
import { useNavigate } from '../lib/nav'
import { useT } from '../lib/i18n'
import { useCoachParams } from '../lib/learning'
import { retryUrl } from '../lib/retry'

/** Shown above a game that is a retry of missed verses. */
export function RetryBanner() {
  const t = useT()
  const { retry } = useCoachParams()
  return retry ? <p className="text-sm font-black text-blue">🎯 {t('Retrying what you missed')}</p> : null
}

/** After a game: practise just the verses that went badly, right away. Records nothing. */
export function RetryButton({ ids, level }: { ids: string[]; level: number }) {
  const t = useT()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  if (!ids.length) return null
  return (
    <button className="mt-1 text-left text-sm font-black text-blue underline" onClick={() => navigate(retryUrl(pathname, level, ids))}>
      🎯 {t(ids.length === 1 ? 'Retry the verse you missed' : 'Retry the {n} verses you missed', { n: ids.length })}
    </button>
  )
}
