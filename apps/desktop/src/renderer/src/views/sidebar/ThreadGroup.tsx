import { isWorking, needsUser, unread } from '@ollupi/core'
import type { ThreadRow, WorkspaceRow } from '@ollupi/protocol'
import { Button, cn, IconButton, ListSkeleton, Spinner, useTooltip } from '@ollupi/ui'
import { Archive, ChevronRight, Ellipsis, Plus, Waypoints } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { openThread } from '../../domains/conversation'
import { go, useOpenThreadId } from '../../domains/navigation'
import { archiveThread, deleteThread, loadMoreThreads, renameThread, threadMenu, useThreads, workspaceMenu } from '../../domains/threads'
import { ended, useTodos } from '../../domains/todos'
import { openNewDraft, setArchived } from '../../domains/workspaces'
import { useLocale, useT } from '../../i18n'
import { shortTime, threadTitle, workspaceName } from '../../i18n/format'
import { useAreaClass } from '../common/useAreaClass'
import { TitleInput } from '../common/TitleInput'
import { WorkspaceSettingsDialog } from '../settings/WorkspaceSettingsDialog'

const SHOWN = 8

/** The Super Agent before there is one: its area, saying what it is, and
 * the button to start it, which makes its hub workspace and opens a draft
 * there. */
export function SuperAgentStart() {
  const m = useT().shell.sidebar
  return (
    <section className="mt-2.5 flex flex-col gap-2 rounded-3xl bg-canvas p-1.5 pb-2.5">
      <div className="flex h-7 items-center gap-1.5 pl-2.5 text-small font-semibold text-fg">
        <Waypoints size={14} aria-hidden className="shrink-0 text-fg-muted" />
        {m.superAgent}
      </div>
      <p className="px-2.5 text-small text-fg-muted">{m.superAgentIntro}</p>
      <div className="px-2.5">
        <Button size="sm" onClick={() => void openNewDraft()}>
          {m.superAgentStart}
        </Button>
      </div>
    </section>
  )
}

/** One workspace's threads, as an area on the map: a field in the
 * workspace's colour holding its name, how many things are in it, and a
 * row for each. A scratch workspace's threads, started in no project, sit
 * on the bare ground, and only while there are some. The hub is the Super
 * Agent's area, on the paper, first on the map, saying how many of the
 * user's todos are not finished yet. */
export function ThreadGroup({ workspace, threads }: { workspace: WorkspaceRow; threads: ThreadRow[] }) {
  const [open, setOpen] = useState(true)
  const [all, setAll] = useState(false)
  const [settings, setSettings] = useState(false)
  const more = useThreads((s) => s.more[workspace.id] ?? false)
  const moreLoading = useThreads((s) => !!s.loading[workspace.id])
  const syncing = useThreads((s) => s.syncing)
  const t = useT()
  const m = t.shell.sidebar
  const hub = workspace.kind === 'hub'
  const scratch = workspace.kind === 'scratch'
  const left = useTodos((s) => (hub ? (s.list ?? []).filter((todo) => !ended(todo)).length : 0))
  const rootTip = useTooltip({ label: workspace.rootPath })
  const area = useAreaClass(workspace.id)
  if (scratch && threads.length === 0) return null
  const visible = all ? threads : threads.slice(0, SHOWN)
  const waiting = threads.filter((t) => needsUser(t.status)).length
  const menu = async () => {
    const picked = await workspaceMenu({ settings: hub ? m.superAgentSettings : m.workspaceSettings, archive: m.archiveWorkspace }, scratch)
    if (picked === 'settings') setSettings(true)
    else if (picked === 'archive') void setArchived(workspace.id, true)
  }

  return (
    <section className={cn('mt-2.5 rounded-3xl p-1.5', hub ? 'bg-canvas' : scratch ? 'bg-canvas/60' : area)}>
      <div className="group flex h-7 items-center gap-1 pr-0.5 pl-2.5">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-baseline gap-1.5 text-left text-small font-semibold text-fg"
          {...(hub || scratch ? {} : rootTip.trigger)}
        >
          {hub && <Waypoints size={14} aria-hidden className="shrink-0 self-center text-fg-muted" />}
          <span className="truncate">{workspaceName(t, workspace)}</span>
          <span className="shrink-0 font-medium text-fg-muted">{m.things(threads.length)}</span>
          {/* The Super Agent's todos are another count than its things: a capsule of their own. */}
          {hub && left > 0 && <span className="shrink-0 self-center rounded-full bg-hover px-2 text-caption leading-5 font-semibold text-fg-muted">{m.tasksLeft(left)}</span>}
          {/* The area says it has something for you, even folded or scrolled past its rows. */}
          {waiting > 0 && <span className="shrink-0 self-center rounded-full bg-accent px-2 text-caption leading-5 font-semibold text-accent-fg">{m.areaWaiting(waiting)}</span>}
          <ChevronRight
            size={12}
            aria-hidden
            className={cn('shrink-0 self-center text-fg-muted opacity-0 transition duration-160 ease-standard group-hover:opacity-100', open && 'rotate-90')}
          />
        </button>
        {!hub && !scratch && rootTip.tooltip}
        {/* Two on hover (DESIGN.md 3.6): a new thing here, and the rest in the menu. */}
        <div className="hidden group-focus-within:flex group-hover:flex">
            <IconButton label={m.newThreadIn(workspaceName(t, workspace))} size="sm" onClick={() => go({ kind: 'draft', workspaceId: workspace.id })}>
              <Plus size={14} />
            </IconButton>
            <IconButton label={m.workspaceMenu} size="sm" aria-haspopup="menu" onClick={() => void menu()}>
              <Ellipsis size={14} />
            </IconButton>
        </div>
      </div>
      {open && (
        <ul className="flex flex-col gap-0.5">
          {visible.map((t) => (
            <ThreadEntry key={t.id} thread={t} />
          ))}
          {threads.length === 0 && (syncing || moreLoading) && (
            <li className="px-1 py-1">
              <ListSkeleton rows={3} />
            </li>
          )}
          {threads.length === 0 && !syncing && !moreLoading && <li className="flex h-8 items-center px-2.5 text-small text-fg-muted">{m.noThreads}</li>}
          {/* The threads read so far show 8 at first; past them, the next page is read. */}
          {threads.length > SHOWN && !all && <MoreButton onClick={() => setAll(true)}>{m.showMore(threads.length - SHOWN)}</MoreButton>}
          {(all || threads.length <= SHOWN) && more && (
            <MoreButton
              loading={moreLoading}
              onClick={() => {
                setAll(true)
                void loadMoreThreads(workspace.id)
              }}
            >
              {m.loadMore}
            </MoreButton>
          )}
          {all && threads.length > SHOWN && <MoreButton onClick={() => setAll(false)}>{m.showLess}</MoreButton>}
        </ul>
      )}
      {settings && <WorkspaceSettingsDialog workspace={workspace} onClose={() => setSettings(false)} />}
    </section>
  )
}

function MoreButton({ onClick, loading, children }: { onClick(): void; loading?: boolean; children: ReactNode }) {
  return (
    <li>
      <button type="button" onClick={onClick} disabled={loading} className="flex h-8 items-center gap-1.5 px-2.5 text-small font-medium text-fg-muted hover:text-fg disabled:opacity-60">
        {loading && <Spinner size={12} />}
        {children}
      </button>
    </li>
  )
}

function ThreadEntry({ thread }: { thread: ThreadRow }) {
  const active = useOpenThreadId() === thread.id
  const [renaming, setRenaming] = useState(false)
  const m = useT()
  const locale = useLocale((s) => s.locale)
  const title = threadTitle(m, thread)
  const s = m.shell.sidebar
  // A turn ended after the person last read it: its title reads in full, with a dot.
  const fresh = unread(thread)
  // The pill says where this one stands: it is the reason to look at the row,
  // so it stays while the pointer is on it. Only the time and the dot give way.
  const marked = needsUser(thread.status) || isWorking(thread.status)
  // Two actions show on hover (DESIGN.md 3.6): archiving, which can be
  // undone, and the menu; renaming and deleting are in the menu, which a
  // right click on the row opens too. A row with a pill keeps it instead: the
  // actions would sit on top of the one thing the row is saying, and both are
  // in that right-click menu.
  const menu = async () => {
    const picked = await threadMenu({ rename: s.renameThread, archive: s.archiveThread, delete: s.deleteThread })
    if (picked === 'rename') setRenaming(true)
    else if (picked === 'archive') void archiveThread(thread.id, true)
    else if (picked === 'delete' && confirm(s.deleteThreadConfirm(title))) void deleteThread(thread.id)
  }
  if (renaming) {
    return (
      <li className="flex h-9 items-center px-1">
        <TitleInput initial={thread.title} label={s.renameThread} className="h-7 w-full rounded-full px-2.5 text-ui" onSave={(t) => renameThread(thread.id, t)} onDone={() => setRenaming(false)} />
      </li>
    )
  }
  return (
    <li className="group relative" data-waiting={needsUser(thread.status) || undefined}>
      <button
        type="button"
        onClick={() => void openThread(thread.id)}
        onDoubleClick={() => setRenaming(true)}
        onContextMenu={(e) => {
          e.preventDefault()
          void menu()
        }}
        className={cn(
          'flex h-9 w-full items-center gap-2 rounded-full px-2.5 text-left text-ui text-fg transition-colors duration-100 ease-standard',
          'focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
          active ? 'bg-canvas font-semibold shadow-sm' : fresh ? 'font-semibold hover:bg-canvas/50' : 'font-medium hover:bg-canvas/50',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <span className={cn('flex shrink-0 items-center', !marked && 'group-focus-within:invisible group-hover:invisible')}>
          {/* One word for where it stands: yours, working, new; otherwise when it last moved. */}
          {needsUser(thread.status) ? (
            <span aria-label={s.waiting} className="rounded-full bg-accent px-2 text-caption leading-5 font-semibold text-accent-fg">
              {s.yours}
            </span>
          ) : isWorking(thread.status) ? (
            <span className="rounded-full bg-canvas/60 px-2 text-caption leading-5 font-semibold text-fg-muted">{s.working}</span>
          ) : fresh ? (
            <span role="img" aria-label={s.unread} className="size-1.5 rounded-full bg-fg" />
          ) : (
            <span className="text-small font-medium text-fg-muted tabular-nums" title={new Date(thread.updatedAt).toLocaleString(locale)}>
              {shortTime(m, locale, thread.updatedAt)}
            </span>
          )}
        </span>
      </button>
      {/* Beside the row rather than in it: a button may not hold buttons. */}
      {!marked && (
        <div className="absolute inset-y-0 right-1.5 hidden items-center group-focus-within:flex group-hover:flex">
          <IconButton label={s.archiveThread} size="sm" onClick={() => void archiveThread(thread.id, true)}>
            <Archive size={13} />
          </IconButton>
          <IconButton label={s.threadMenu} size="sm" aria-haspopup="menu" onClick={() => void menu()}>
            <Ellipsis size={13} />
          </IconButton>
        </div>
      )}
    </li>
  )
}
