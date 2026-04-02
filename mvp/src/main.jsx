import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

function hideLoader() {
  const loader = document.getElementById('app-loader')
  if (loader) {
    loader.classList.add('hide')
    // Remove from DOM after the CSS transition completes
    setTimeout(() => loader.remove(), 600)
  }
}

// Render React app immediately (behind the loader)
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Hide loader once fonts are ready OR after 2 seconds max
// (prevents permanent black screen if fonts fail to load)
const forceHideTimer = setTimeout(hideLoader, 2000)

document.fonts.ready.then(() => {
  clearTimeout(forceHideTimer)
  const checkFont = () => document.fonts.check('24px "Material Symbols Outlined"')

  if (checkFont()) {
    hideLoader()
  } else {
    const interval = setInterval(() => {
      if (checkFont()) {
        clearInterval(interval)
        hideLoader()
      }
    }, 100)
    setTimeout(() => {
      clearInterval(interval)
      hideLoader()
    }, 2000)
  }
})
