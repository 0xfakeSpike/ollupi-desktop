import { hubOf } from '@ollupi/core'
import { IconButton } from '@ollupi/ui'
import { Ellipsis, Network } from 'lucide-react'
import { useState } from 'react'
import { useNavigation } from '../../domains/navigation'
import { openSuperAgent, superAgentThread } from '../../domains/superAgent'
import { archiveThread, useThreads } from '../../domains/threads'
import { ended, useTodos } from '../../domains/todos'
import { setArchived, useWorkspaces } from '../../domains/workspaces'
import { useT } from '../../i18n'
import { desktop } from '../../platform/desktop'
import { WorkspaceSettingsDialog } from '../settings/WorkspaceSettingsDialog'
import { SidebarIndicator } from './SidebarIndicator'

export function SuperAgentEntry() {
  const m = useT().shell.sidebar
  const hub = useWorkspaces((s) => hubOf(s.list))
  const thread = useThreads((s) => hub && superAgentThread(s.list, hub.id))
  const left = useTodos((s) => (s.list ?? []).filter((todo) => !ended(todo)).length)
  const screen = useNavigation((s) => s.screen)
  const active = hub && (screen.kind === 'draft' ? screen.workspaceId === hub.id : screen.kind === 'thread' && screen.threadId === thread?.id)
  const [settings, setSettings] = useState(false)

  async function menu() {
    if (!hub) return
    const action = await desktop.contextMenu([
      { id: 'settings', label: m.superAgentSettings },
      ...(thread ? [{ id: 'archiveThread', label: m.archiveThread }] : []),
      { id: 'archiveWorkspace', label: m.archiveWorkspace },
    ])
    if (action === 'settings') setSettings(true)
    if (action === 'archiveThread' && thread) void archiveThread(thread.id, true)
    if (action === 'archiveWorkspace') void setArchived(hub.id, true)
  }

  return (
    <div className="group relative min-w-0">
      <button
        type="button"
        onClick={() => void openSuperAgent()}
        onContextMenu={(e) => {
          e.preventDefault()
          void menu()
        }}
        aria-current={active ? 'page' : undefined}
        title={left > 0 ? m.tasksLeft(left) : undefined}
        className="flex h-8.25 w-full items-center justify-center gap-1.25 rounded-lg text-small hover:bg-hover aria-[current=page]:bg-selected aria-[current=page]:font-semibold"
      >
        <Network size={14} aria-hidden className={hub ? 'shrink-0 group-focus-within:invisible group-hover:invisible' : 'shrink-0'} />
        <span className="truncate">{m.superAgent}</span>
        {thread && <SidebarIndicator thread={thread} />}
      </button>
      {hub && (
        <div className="absolute inset-y-0 left-0.5 hidden items-center group-focus-within:flex group-hover:flex">
          <IconButton label={m.workspaceMenu} size="sm" aria-haspopup="menu" onClick={() => void menu()}>
            <Ellipsis size={14} />
          </IconButton>
        </div>
      )}
      {hub && settings && <WorkspaceSettingsDialog workspace={hub} onClose={() => setSettings(false)} />}
    </div>
  )
}
