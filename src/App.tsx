import { NavLink, Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import Browse from './pages/Browse'
import NewMemory from './pages/NewMemory'
import MemoryView from './pages/MemoryView'
import TypeGame from './pages/TypeGame'
import LettersGame from './pages/LettersGame'
import FadeGame from './pages/FadeGame'
import OrderGame from './pages/OrderGame'

const tab = ({ isActive }: { isActive: boolean }) =>
  `flex-1 flex flex-col items-center gap-1 py-2 rounded-xl border-2 text-xs uppercase tracking-wider ${
    isActive ? 'border-blue bg-blue-soft text-blue' : 'border-transparent text-muted'
  }`

export default function App() {
  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col">
      <main className="flex-1 overflow-y-auto px-4 pb-6 pt-6">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/bible/*" element={<Browse />} />
          <Route path="/new" element={<NewMemory />} />
          <Route path="/memory/:id" element={<MemoryView />} />
          <Route path="/memory/:id/type/:chunkId" element={<TypeGame />} />
          <Route path="/memory/:id/letters/:chunkId" element={<LettersGame />} />
          <Route path="/memory/:id/fade/:chunkId/:variant" element={<FadeGame />} />
          <Route path="/memory/:id/order/:chunkId" element={<OrderGame />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <nav className="flex gap-2 border-t-2 border-line bg-white px-3 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-2">
        <NavLink to="/" end className={tab}><span className="text-xl">🏠</span>Learn</NavLink>
        <NavLink to="/bible" className={tab}><span className="text-xl">📖</span>Bible</NavLink>
      </nav>
    </div>
  )
}
