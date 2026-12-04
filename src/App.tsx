import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { NavLink } from './lib/nav'
import { useT } from './lib/i18n'
import { applyTheme } from './lib/theme'
import { useAppBadge } from './lib/forecast'
import { backfillGoalDays } from './lib/goal'
import { useChunkInfos } from './lib/learning'
import { stopSpeaking } from './lib/speech'
import { useUnlockAudio } from './lib/sound'
import { useViewportFit } from './lib/viewport'
import { useSettings } from './store'
import Memories from './pages/Memories'
import Home from './pages/Home'
import DailyDone from './pages/DailyDone'
import About from './pages/About'
import Suggestions from './pages/Suggestions'
import Import from './pages/Import'
import Browse from './pages/Browse'
import NewMemory from './pages/NewMemory'
import MemoryView from './pages/MemoryView'
import TypeGame from './pages/TypeGame'
import LettersGame from './pages/LettersGame'
import FadeGame from './pages/FadeGame'
import OrderGame from './pages/OrderGame'
import ReciteGame from './pages/ReciteGame'
import ChunkOrderGame from './pages/ChunkOrderGame'
import CardsGame from './pages/CardsGame'
import BlurGame from './pages/BlurGame'
import VerseOrderGame from './pages/VerseOrderGame'
import ExamGame from './pages/ExamGame'
import ChooseGame from './pages/ChooseGame'
import NextGame from './pages/NextGame'
import WeakSpotsGame from './pages/WeakSpotsGame'

const tab = ({ isActive }: { isActive: boolean }) =>
  `flex-1 flex flex-col items-center gap-1 py-2 rounded-xl border-2 text-xs uppercase tracking-wider ${
    isActive ? 'border-blue bg-blue-soft text-blue' : 'border-transparent text-muted'
  }`

export default function App() {
  const t = useT()
  // Game pages restart on every navigation, even to the same route (coach "Continue").
  const { key, pathname } = useLocation()
  const theme = useSettings((s) => s.theme)
  const lang = useSettings((s) => s.lang)

  useEffect(() => {
    applyTheme(theme)
    if (theme !== 'system') return
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [theme])
  useViewportFit()
  useEffect(() => { stopSpeaking() }, [pathname]) // moving to another page silences the voice
  // The number of verses due now, on the app icon where the phone allows it.
  const infos = useChunkInfos()
  useAppBadge(infos?.filter((i) => !i.locked).reduce((n, i) => n + i.dueCount, 0))
  useEffect(() => { void backfillGoalDays() }, []) // once: mark earlier days that met the goal
  useUnlockAudio()
  useEffect(() => { document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en' }, [lang])
  return (
    <div className="mx-auto flex max-w-2xl flex-col" style={{ height: 'var(--app-h, 100%)' }}>
      <main className="flex-1 overflow-y-auto overscroll-x-none px-4 pb-6 pt-6">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/ideas" element={<Suggestions />} />
          <Route path="/import" element={<Import />} />
          <Route path="/weak" element={<WeakSpotsGame />} />
          <Route path="/about" element={<About />} />
          <Route path="/done" element={<DailyDone />} />
          <Route path="/memories" element={<Memories />} />
          <Route path="/bible/*" element={<Browse />} />
          <Route path="/new" element={<NewMemory />} />
          <Route path="/memory/:id" element={<MemoryView />} />
          <Route path="/memory/:id/type/:chunkId" element={<TypeGame key={key} />} />
          <Route path="/memory/:id/letters/:chunkId" element={<LettersGame key={key} />} />
          <Route path="/memory/:id/fade/:chunkId/:variant" element={<FadeGame key={key} />} />
          <Route path="/memory/:id/order/:chunkId" element={<OrderGame key={key} />} />
          <Route path="/memory/:id/next/:chunkId" element={<NextGame key={key} />} />
          <Route path="/memory/:id/choose/:chunkId" element={<ChooseGame key={key} />} />
          <Route path="/memory/:id/cards/:chunkId" element={<CardsGame key={key} />} />
          <Route path="/memory/:id/blur/:chunkId" element={<BlurGame key={key} />} />
          <Route path="/memory/:id/verses/:chunkId" element={<VerseOrderGame key={key} />} />
          <Route path="/memory/:id/exam" element={<ExamGame key={key} />} />
          <Route path="/memory/:id/chunks" element={<ChunkOrderGame key={key} />} />
          <Route path="/memory/:id/recite/:chunkId" element={<ReciteGame key={key} />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <nav className="flex gap-2 border-t-2 border-line bg-surface px-3 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-2">
        <NavLink to="/" end className={tab}><span className="text-xl">🏠</span>{t('Home')}</NavLink>
        <NavLink to="/memories" className={({ isActive }) => tab({ isActive: isActive || pathname.startsWith('/memory/') })}><span className="text-xl">📜</span>{t('Memories')}</NavLink>
        <NavLink to="/bible" className={tab}><span className="text-xl">📖</span>{t('Bible')}</NavLink>
      </nav>
    </div>
  )
}
