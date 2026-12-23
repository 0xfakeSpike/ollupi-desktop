// Top-level composition: the backend screen until the first sync, then the
// shell with the sidebar and the current screen.

import { useConnection } from '../gateway/connection'
import { IconButton } from '@ollupi/ui'
import { PanelLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { openNewDraft } from '../domains/drafts'
import { go, useNavigation, usePanel, usePanelFile } from '../domains/navigation'
import { RadarScreen } from './RadarScreen'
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
        <DesktopShell />
      ) : (
        <BackendScreen />
      )}
      <Toasts />
    </>
  )
}

function DesktopShell() {
  const t = useT().shell.sidebar
  const panel = usePanel()
  const file = usePanelFile()
  const [collapsed, setCollapsed] = useState(false)
  const [showDuringReview, setShowDuringReview] = useState(false)
  const reviewing = panel === 'files' && !!file
  useEffect(() => {
    if (!reviewing) setShowDuringReview(false)
  }, [reviewing])
  return (
    <div className="flex h-full flex-col bg-ground">
      <ContractBanner />
      <div className="app-shell relative flex min-h-0 flex-1" data-folded={collapsed || undefined} data-show-nav={showDuringReview || undefined}>
        <Sidebar onCollapse={() => {
          if (reviewing) setShowDuringReview(false)
          else setCollapsed(true)
        }} />
        <div className="show-sidebar absolute top-0 left-20 z-10 h-13.5 items-center">
          <IconButton label={t.showSidebar} onClick={() => {
            setCollapsed(false)
            setShowDuringReview(reviewing)
          }}>
            <PanelLeft size={16} />
          </IconButton>
        </div>
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
          <CurrentScreen />
        </main>
      </div>
      <AddWorkspaceDialog />
    </div>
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
