import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { installGoalTracking } from './lib/goal'
import { normalizeStartHistory } from './lib/navPlan'
import './index.css'

registerSW({ immediate: true })
installGoalTracking() // remember the days the daily goal was reached
// Back leads Home, then out of the app: make sure Home sits beneath a page the app was opened on.
normalizeStartHistory()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
