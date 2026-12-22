import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { applyTheme, loadTheme, onThemeChange, watchSystemMode } from './lib/theme'
import './style.css'

let theme = loadTheme()
applyTheme(theme)
onThemeChange((pref) => {
  theme = pref
})
watchSystemMode(() => theme)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
