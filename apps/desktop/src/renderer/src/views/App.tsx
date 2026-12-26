// Top-level composition: the backend screen until the first sync, then the
// shell with the sidebar and the current screen.

import { useConnection } from '../gateway/connection'
import { useEffect, useState } from 'react'
import { openNewDraft } from '../domains/drafts'
import { go, useNavigation } from '../domains/navigation'
import { RadarScreen } from './RadarScreen'
import { useWorkspaces } from '../domains/workspaces'
import { useT } from '../i18n'
import { BackendScreen, closeWelcomePreview, useWelcomePreview, WelcomePreview } from './backend/BackendScreen'
import { CapabilitiesScreen } from './capabilities/CapabilitiesScreen'
import { AddWorkspaceDialog } from './common/AddWorkspaceDialog'
import { Toasts } from './common/Toasts'
import { ConversationScreen } from './conversation/ConversationScreen'
import { DraftScreen } from './draft/DraftScreen'
import { CronScreen } from './cron/CronScreen'
import { MemoryScreen } from './memory/MemoryScreen'
import { SearchScreen } from './search/SearchScreen'
import { ModelsScreen, UsageScreen } from './settings/PlatformScreens'
import { SettingsScreen } from './settings/SettingsScreen'
import { Sidebar } from './sidebar/Sidebar'

export function App() {
  useSearchShortcut()
  const synced = useConnection((s) => s.synced)
  const failed = useConnection((s) => s.backend.status === 'failed')
  const previewWelcome = useWelcomePreview((s) => s.open)
  const [splashDone, setSplashDone] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (splashDone) return
    const timer = setTimeout(() => setSplashDone(true), 1350)
    return () => clearTimeout(timer)
  }, [splashDone])
  // After the first sync (and a brief cold-launch splash) the UI stays up
  // through reconnects and restarts; only a failed backend takes over.
  return (
    <>
      {synced && !failed && splashDone ? (
        // The sidebar sits on the window's ground; the screen is one large
        // rounded sheet laid on it (DESIGN.md §0, stone and moss).
        <div className="ground-wash flex h-full flex-col bg-ground">
          <ContractBanner />
          <div className="flex min-h-0 flex-1">
            <Sidebar />
            <main className="sheet-lift my-2.5 mr-2.5 flex min-w-0 flex-1 flex-col overflow-hidden rounded-3xl bg-canvas">
              <CurrentScreen />
            </main>
          </div>
          <AddWorkspaceDialog />
        </div>
      ) : (
        <BackendScreen />
      )}
      {previewWelcome && <WelcomePreview onClose={closeWelcomePreview} />}
      <Toasts />
    </>
  )
}

/** ⌘K opens search and ⌘N opens a new conversation. */
function useSearchShortcut(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.metaKey || e.shiftKey || e.altKey || e.ctrlKey) return
      const key = e.key.toLowerCase()
      if (key === 'k') {
        e.preventDefault()
        go({ kind: 'search' })
      } else if (key === 'n') {
        e.preventDefault()
        openNewDraft()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/** The backend serves a different contract than the UI was built from, so
 * the UI's types may not describe what it receives. */
function ContractBanner() {
  const mismatch = useConnection((s) => s.contractMismatch)
  const m = useT()
  if (!mismatch) return null
  return (
    <div className="drag flex shrink-0 items-center justify-center gap-2 border-b border-line bg-canvas px-4 py-1.5 pl-24 text-small text-warning">
      {m.shell.contractBanner(mismatch.server.slice(0, 8), mismatch.ui.slice(0, 8))}
    </div>
  )
}

function CurrentScreen() {
  const screen = useNavigation((s) => s.screen)
  switch (screen.kind) {
    case 'radar':
      return <RadarScreen />
    case 'draft':
      return <DraftScreen workspaceId={screen.workspaceId} />
    case 'thread':
      return <ConversationScreen key={screen.threadId} threadId={screen.threadId} />
    case 'search':
      return <SearchScreen />
    case 'memory':
      return <MemoryScreen found={screen.found} />
    case 'cron':
      return <CronScreen found={screen.found} />
    case 'capabilities':
      return <CapabilitiesScreen tab={screen.tab} />
    case 'models':
      return <ModelsScreen />
    case 'usage':
      return <UsageScreen />
    case 'settings':
      return <SettingsScreen tab={screen.tab} />
  }
}
