import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { applySeasonalThemeClass } from './config/seasonalTheme'
import { initPostHog } from './lib/analytics/posthog'

applySeasonalThemeClass()
initPostHog()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
