import { useState } from 'react'
import { isIos, useInstall } from '../lib/install'
import { useT } from '../lib/i18n'

const KEY = 'memorizer-install-hidden'
const hidden = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

/** In a browser tab: a button to install the app. Hidden once installed (or dismissed). */
export default function InstallCard() {
  const t = useT()
  const { installed, install } = useInstall()
  const [gone, setGone] = useState(hidden)
  const [help, setHelp] = useState(false)
  if (installed || gone) return null

  const dismiss = () => { try { localStorage.setItem(KEY, '1') } catch { /* private mode */ } setGone(true) }
  const onClick = async () => { if ((await install()) === 'manual') setHelp(true) }

  return (
    <section className="card flex flex-col gap-2 bg-blue-soft p-4" aria-label={t('Install the app')}>
      <div className="flex items-start gap-3">
        <span className="text-3xl" aria-hidden>📲</span>
        <div className="min-w-0 flex-1">
          <div className="font-black">{t('Install the app')}</div>
          <p className="text-sm text-muted">{t('Open it from your home screen, full screen, and use it offline.')}</p>
        </div>
        <button className="text-xl text-muted" onClick={dismiss} aria-label={t('Hide')}>✕</button>
      </div>
      <button className="btn btn-blue w-full" onClick={() => void onClick()}>⬇ {t('Download the app')}</button>
      {help && (
        <p role="status" className="text-sm text-blue">
          {isIos()
            ? t('On iPhone: tap the Share button in Safari, then “Add to Home Screen”.')
            : t('In your browser menu, choose “Install app” or “Add to Home screen”.')}
        </p>
      )}
    </section>
  )
}
