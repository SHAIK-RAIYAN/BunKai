import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.tsx'

const rootEl = document.getElementById('root')
const isStaticSeoPage = document.getElementById('seo-prerender') !== null

if (rootEl && !isStaticSeoPage) {
  const app = (
    <StrictMode>
      <App />
    </StrictMode>
  )

  if (rootEl.hasChildNodes()) {
    hydrateRoot(rootEl, app)
  } else {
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
