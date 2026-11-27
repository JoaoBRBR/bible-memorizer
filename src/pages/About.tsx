import { Link } from 'react-router-dom'
import { useT } from '../lib/i18n'

/** Credits and licences for the Bible texts bundled with the app. */
export default function About() {
  const t = useT()
  return (
    <div className="flex flex-col gap-5 pb-10">
      <Link to="/" className="text-blue">← {t('Home')}</Link>
      <h1 className="text-2xl font-black">📖 Memorizer</h1>
      <p className="text-muted">{t('A small app to hide Bible verses in your heart: games, daily practice and spaced review. Your memories and progress stay on this device. Use Backup in Settings to move them to another one.')}</p>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm uppercase tracking-widest text-muted">{t('Bible texts')}</h2>
        <div className="card p-3">
          <div className="font-black">Bíblia Livre</div>
          <p className="text-sm text-muted">{t('Licensed under Creative Commons Attribution 4.0 (CC BY 4.0). Text from the Bíblia Livre project, obtained through the damarals/biblias collection.')}</p>
        </div>
        <div className="card p-3">
          <div className="font-black">Almeida 1911</div>
          <p className="text-sm text-muted">{t('Public domain. Obtained through the damarals/biblias collection.')}</p>
        </div>
        <p className="text-sm text-muted">{t('Other translations are not part of the app. You can add your own Bible file in Settings; it stays on your device.')}</p>
      </section>
    </div>
  )
}
