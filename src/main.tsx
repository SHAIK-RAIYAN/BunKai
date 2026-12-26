import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.tsx'

const rootEl = document.getElementById('root')
const isStaticSeoPage = document.getElementById('seo-prerender') !== null
const normalizedPath = window.location.pathname.replace(/\/+$/, '') || '/'
const isHomeRoute = normalizedPath === '/' || normalizedPath === '/index.html'

if (rootEl && !isStaticSeoPage) {
  const app = (
    <StrictMode>
      <App />
    </StrictMode>
  )

  if (rootEl.hasChildNodes() && isHomeRoute) {
    hydrateRoot(rootEl, app)
  } else {
    if (rootEl.hasChildNodes()) {
      rootEl.innerHTML = ''
    }
    createRoot(rootEl).render(app)
  }
}

registerSW({
  onNeedRefresh() {
    // Optional: show a toast or modal to let the user refresh
  },
  onOfflineReady() {
    console.log('App ready to work offline')
  },
})
