import { LucideProvider } from 'lucide-react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { startAppearance } from './domains/appearance'
import { startDrafts } from './domains/drafts'
import { showBrowser, startNavigation } from './domains/navigation'
import { startNotifications } from './domains/notifications'
import { startPresenceWriter } from './domains/presence'
import { startUpdate } from './domains/update'
import { startSession } from './gateway/session'
import { startLocale } from './i18n/locale'
import { desktop } from './platform/desktop'
import './styles.css'
import { App } from './views/App'
import { BreakoutOverlay } from './views/backend/BreakoutOverlay'

const isBreakout = new URLSearchParams(location.search).get('mode') === 'breakout'

if (isBreakout) {
  document.documentElement.style.background = 'transparent'
  document.body.style.background = 'transparent'
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BreakoutOverlay />
    </StrictMode>,
  )
} else {
  startLocale()
  startAppearance()
  startNavigation()
  startDrafts()
  void startSession()
  startPresenceWriter()
  desktop.browser.onUsed(showBrowser)
  startUpdate()
  startNotifications()

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <LucideProvider strokeWidth={1.75}>
        <App />
      </LucideProvider>
    </StrictMode>,
  )
}
