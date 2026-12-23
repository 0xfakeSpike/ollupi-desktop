import { groupByWorkspace, needsUser } from '@ollupi/core'
import type { ThreadRow, WorkspaceRow } from '@ollupi/protocol'
import { IconButton, Picker, useTooltip } from '@ollupi/ui'
import { Blocks, Bookmark, ChartColumn, Clock3, Cpu, Inbox, PanelLeft, Plus, Radar, Search, Settings, SquarePen } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { openThread } from '../../domains/conversation'
import { openNewDraft } from '../../domains/drafts'
import { go, useNavigation, useOpenThreadId } from '../../domains/navigation'
import { profileName, useProfile } from '../../domains/profile'
import { useThreads } from '../../domains/threads'
import { addWorkspace, openRadar, useWorkspaces } from '../../domains/workspaces'
import { useT } from '../../i18n'
import { threadTitle, workspaceName, workspaceSource } from '../../i18n/format'
import { UpdatePrompt } from '../common/Update'
import { Wordmark } from '../common/Wordmark'
import { ArchivedThreads } from './ArchivedThreads'
import { ArchivedWorkspaces } from './ArchivedWorkspaces'
import { ConnectionStatus } from './ConnectionStatus'
import { SuperAgentEntry } from './SuperAgentEntry'
import { ThreadGroup } from './ThreadGroup'

const actionClass = 'flex h-8.25 w-full items-center gap-2.5 rounded-lg px-2.25 text-left text-ui hover:bg-hover aria-[current=page]:bg-selected aria-expanded:bg-selected disabled:text-fg-muted disabled:hover:bg-transparent'

/** Only the workspace list scrolls. Inbox and tools stay in reach on long lists. */
export function Sidebar({ onCollapse }: { onCollapse: () => void }) {
  const workspaces = useWorkspaces((s) => s.list)
  const threads = useThreads((s) => s.list)
  const screen = useNavigation((s) => s.screen)
  const t = useT()
  const m = t.shell.sidebar
  const profile = useProfile((s) => s.list.find((p) => p.id === s.current))
  const groups = useMemo(() => groupByWorkspace(workspaces, threads), [workspaces, threads])

  return (
    <aside className="app-sidebar flex w-60 shrink-0 flex-col border-r border-line bg-ground text-fg">
      {/* The native window controls occupy the leading edge. */}
      <div className="drag flex h-13.5 shrink-0 items-center pr-2.75 pl-20">
        <Wordmark className="mx-auto h-6 w-auto" />
        <IconButton label={m.collapseSidebar} onClick={onCollapse}>
          <PanelLeft size={16} />
        </IconButton>
      </div>
      <nav className="shrink-0 px-2.75 pt-1">
        <button
          type="button"
          onClick={openNewDraft}
          aria-current={screen.kind === 'draft' && !screen.workspaceId ? 'page' : undefined}
          className={actionClass}
        >
          <SquarePen size={16} aria-hidden />
          {m.newThread}
          <kbd className="ml-auto font-sans text-caption text-fg-subtle">⌘ N</kbd>
        </button>
        <button type="button" onClick={() => go({ kind: 'search' })} aria-current={screen.kind === 'search' ? 'page' : undefined} className={actionClass}>
          <Search size={16} aria-hidden />
          {m.search}
          <kbd className="ml-auto font-sans text-caption text-fg-subtle">⌘ K</kbd>
        </button>
        <PendingThreads threads={threads} workspaces={workspaces} />
        <div className="mt-2 grid grid-cols-[1.5fr_1fr] border-t border-line pt-1.75">
          <SuperAgentEntry />
          <button
            type="button"
            onClick={() => void openRadar()}
            aria-current={screen.kind === 'radar' ? 'page' : undefined}
            className="flex h-8.25 items-center justify-center gap-1.25 rounded-lg text-small hover:bg-hover aria-[current=page]:bg-selected aria-[current=page]:font-semibold"
          >
            <Radar size={14} aria-hidden /> Radar
          </button>
        </div>
      </nav>
      <div className="mt-2.5 flex shrink-0 items-center justify-between pr-2.75 pl-5">
        <h2 className="text-small font-medium text-fg-muted">{m.workspaces}</h2>
        <IconButton size="sm" label={m.addWorkspace} onClick={() => void addWorkspace()}>
          <Plus size={15} />
        </IconButton>
      </div>
      <div className="sidebar-list scroll-centered min-h-0 flex-1 overflow-y-auto px-1.25 pb-2">
        {groups.filter((g) => g.workspace.kind === 'project').map((g) => (
          <ThreadGroup key={g.workspace.id} workspace={g.workspace} threads={g.threads} />
        ))}
        {groups.filter((g) => g.workspace.kind === 'scratch').map((g) => (
          <ThreadGroup key={g.workspace.id} workspace={g.workspace} threads={g.threads} />
        ))}
        <ArchivedThreads />
        <ArchivedWorkspaces workspaces={workspaces.filter((w) => w.archivedAt)} />
      </div>
      <div className="mx-2.75 max-h-1/3 overflow-y-auto">
        <UpdatePrompt />
        <ConnectionStatus />
      </div>
      <nav className="mx-2.75 grid shrink-0 grid-cols-[1fr_1.24fr_1fr] gap-y-0.75 border-t border-line pt-2.25 pb-2.75 text-small text-fg-muted [&:lang(en)]:grid-cols-[1fr_1.05fr_1.15fr] [&:lang(en)]:text-caption">
        <div role="group" aria-label={m.platform} className="contents">
          <NavItem icon={<Cpu size={14} />} active={screen.kind === 'models'} onClick={() => go({ kind: 'models' })}>
            {m.models}
          </NavItem>
          <NavItem icon={<ChartColumn size={14} />} active={screen.kind === 'usage'} onClick={() => go({ kind: 'usage' })}>
            {m.usage}
          </NavItem>
          <NavItem icon={<Blocks size={14} />} active={screen.kind === 'capabilities'} onClick={() => go({ kind: 'capabilities', tab: 'skills' })}>
            {m.capabilities}
          </NavItem>
        </div>
        <div role="group" aria-label={m.mine} className="contents">
          <NavItem icon={<Bookmark size={14} />} active={screen.kind === 'memory'} onClick={() => go({ kind: 'memory' })}>
            {m.memory}
          </NavItem>
          <NavItem icon={<Clock3 size={14} />} active={screen.kind === 'cron'} onClick={() => go({ kind: 'cron' })}>
            {m.cron}
          </NavItem>
          <NavItem
            icon={<Settings size={14} />}
            tip={profileName(profile, t.shell.profiles.unnamed)}
            active={screen.kind === 'settings'}
            onClick={() => go({ kind: 'settings', tab: 'profiles' })}
          >
            {m.settings}
          </NavItem>
        </div>
      </nav>
    </aside>
  )
}

/** One pending conversation opens directly. With several, show where and why each is waiting. */
function PendingThreads({ threads, workspaces }: { threads: ThreadRow[]; workspaces: WorkspaceRow[] }) {
  const t = useT()
  const m = t.shell.sidebar
  const active = useOpenThreadId()
  const pending = threads.filter((thread) => needsUser(thread.status))
  const label = pending.length ? `${m.inbox} · ${pending.length}` : m.inbox
  const content = (
    <>
      <Inbox size={16} aria-hidden />
      {m.inbox}
      {pending.length > 0 && (
        <span className="ml-auto min-w-4.5 rounded-md bg-accent-soft px-1 text-center text-caption leading-4.5 font-semibold text-accent">
          {pending.length}
        </span>
      )}
    </>
  )
  if (pending.length <= 1) {
    const thread = pending[0]
    return (
      <button
        type="button"
        aria-label={label}
        title={thread ? threadTitle(t, thread) : m.inboxEmpty}
        disabled={!thread}
        onClick={() => thread && void openThread(thread.id)}
        className={actionClass}
      >
        {content}
      </button>
    )
  }
  return (
    <Picker
      label={label}
      value={active}
      className={actionClass}
      options={pending.map((thread) => {
        const workspace = workspaces.find((w) => w.id === thread.workspaceId)
        const status = thread.status === 'waitingOnApproval' ? m.awaitingApproval : m.awaitingInput
        return {
          value: thread.id,
          label: threadTitle(t, thread),
          description: workspace ? [workspaceName(t, workspace), workspaceSource(t, workspace), status].filter(Boolean).join(' · ') : status,
        }
      })}
      onChange={(id) => void openThread(id)}
    >
      {content}
    </Picker>
  )
}

function NavItem({ icon, tip, active, onClick, children }: { icon: ReactNode; tip?: string; active: boolean; onClick(): void; children: string }) {
  const tooltip = useTooltip({ label: tip ?? '' })
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        className="flex h-8.25 min-w-0 items-center justify-center gap-1.25 rounded-lg hover:bg-hover hover:text-fg aria-[current=page]:bg-selected aria-[current=page]:font-semibold aria-[current=page]:text-fg [&:lang(en)]:gap-0.5 [&:lang(en)]:tracking-tight"
        {...(tip ? tooltip.trigger : {})}
      >
        {icon}
        <span className="truncate">{children}</span>
      </button>
      {tip && tooltip.tooltip}
    </>
  )
}
