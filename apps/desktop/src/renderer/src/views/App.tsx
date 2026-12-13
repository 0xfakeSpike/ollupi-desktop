// Top-level composition: the backend screen until the first sync, then the
// shell with the sidebar and the current screen.

import { useConnection } from '../gateway/connection'
import { useEffect } from 'react'
import { go, useNavigation } from '../domains/navigation'
import { RadarScreen } from './RadarScreen'
import { openSuperAgent } from '../domains/superAgent'
import { useWorkspaces } from '../domains/workspaces'
import { useT } from '../i18n'
import { BackendScreen } from './backend/BackendScreen'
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
  // After the first sync the UI stays up through reconnects and restarts
  // (the sidebar shows the connection); only a failed backend takes over.
  return (
    <>
      {synced && !failed ? (
        // The sidebar sits on the window's ground; the screen is one large
        // rounded sheet laid on it (DESIGN.md §0, stone and moss).
        <div className="ground-wash flex h-full flex-col bg-ground">
          <ContractBanner />
          <div className="flex min-h-0 flex-1">
            <Sidebar />
            <main className="sheet-lift my-2.5 mr-2.5 flex min-w-0 flex-1 flex-col overflow-hidden rounded-4xl bg-canvas">
              <CurrentScreen />
            </main>
          </div>
          <AddWorkspaceDialog />
        </div>
      ) : (
        <BackendScreen />
      )}
      <Toasts />
    </>
  )
}

/** ⌘K opens search and ⌘N returns to the Super Agent from anywhere. */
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
        void openSuperAgent()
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
  const radar = useWorkspaces(s => s.list.find(w => w.kind === 'radar' && !w.archivedAt))
  switch (screen.kind) {
    case 'radar':
      return radar && radar.id === screen.workspaceId ? <RadarScreen key={radar.id} workspace={radar} /> : null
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
