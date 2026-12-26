import { hubOf, needsUser } from '@ollupi/core'
import { cn } from '@ollupi/ui'
import markDuskSvg from '../../../../../../../assets/brand/mark-dusk.svg'
import { Ellipsis } from 'lucide-react'
import { IconButton } from '@ollupi/ui'
import { useState } from 'react'
import { useNavigation } from '../../domains/navigation'
import { openSuperAgent, superAgentThread } from '../../domains/superAgent'
import { archiveThread, useThreads } from '../../domains/threads'
import { ended, useTodos } from '../../domains/todos'
import { setArchived, useWorkspaces } from '../../domains/workspaces'
import { useT } from '../../i18n'
import { desktop } from '../../platform/desktop'
import { ThreadIndicator } from '../common/ThreadIndicator'
import { WorkspaceSettingsDialog } from '../settings/WorkspaceSettingsDialog'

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
    <div className="group relative mt-1" data-waiting={!active && needsUser(thread?.status) ? 1 : undefined}>
      <button
        type="button"
        onClick={() => void openSuperAgent()}
        onContextMenu={(e) => {
          e.preventDefault()
          void menu()
        }}
        aria-current={active ? 'page' : undefined}
        className="sidebar-agent flex h-10 w-full items-center gap-2 rounded-xl bg-canvas px-3 text-ui font-medium hover:bg-hover aria-[current=page]:bg-ink/10 aria-[current=page]:text-ink"
      >
        <img
          src={markDuskSvg}
          alt=""
          aria-hidden
          draggable={false}
          className={cn(
            'size-5 shrink-0 rounded-md select-none transition-shadow duration-200',
            (active || left > 0) && 'shadow-[0_0_0_2px_rgba(123,109,168,0.28)]',
          )}
        />
        <span className="truncate">{m.superAgent}</span>
        {left > 0 && <span className="shrink-0 rounded-full bg-hover px-2 text-caption leading-5 font-semibold text-fg">{m.tasksLeft(left)}</span>}
        {thread && !active && <span className="ml-auto flex shrink-0 items-center transition-[margin] duration-100 ease-standard group-focus-within:mr-6 group-hover:mr-6"><ThreadIndicator thread={thread} /></span>}
      </button>
      {hub && (
        <div className="absolute inset-y-0 right-1 hidden items-center group-focus-within:flex group-hover:flex">
          <IconButton label={m.workspaceMenu} size="sm" aria-haspopup="menu" onClick={() => void menu()}>
            <Ellipsis size={14} />
          </IconButton>
        </div>
      )}
      {hub && settings && <WorkspaceSettingsDialog workspace={hub} onClose={() => setSettings(false)} />}
    </div>
  )
}
