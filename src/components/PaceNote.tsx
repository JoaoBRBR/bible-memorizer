import { useT } from '../lib/i18n'
import { usePace } from '../lib/pace'

/** "Faster than usual" / "slower than usual", shown with the result of a game. */
export default function PaceNote() {
  const t = useT()
  const pace = usePace((s) => s.pace)
  if (pace === 'faster') return <div className="text-sm font-black">⚡ {t('Faster than your usual')}</div>
  if (pace === 'slower') return <div className="text-sm font-black">🐢 {t('Slower than your usual: this needs more practice')}</div>
  return null
}
