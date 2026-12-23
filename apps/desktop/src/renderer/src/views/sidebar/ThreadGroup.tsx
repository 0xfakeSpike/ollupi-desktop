import { isWorking, needsUser, unread } from '@ollupi/core'
import type { ThreadRow, WorkspaceRow } from '@ollupi/protocol'
import { cn, IconButton, ListSkeleton, Spinner, useTooltip } from '@ollupi/ui'
import { Archive, ChevronRight, Ellipsis, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { openThread } from '../../domains/conversation'
import { go, useNavigation, useOpenThreadId } from '../../domains/navigation'
import { archiveThread, deleteThread, loadMoreThreads, renameThread, threadMenu, useThreads, workspaceMenu } from '../../domains/threads'
import { setArchived } from '../../domains/workspaces'
import { useLocale, useT } from '../../i18n'
import { shortTime, threadTitle, workspaceName } from '../../i18n/format'
import { ThreadIndicator } from '../common/ThreadIndicator'
import { useAreaClass } from '../common/useAreaClass'
import { TitleInput } from '../common/TitleInput'
import { WorkspaceSettingsDialog } from '../settings/WorkspaceSettingsDialog'
import { WorkspaceLabel } from './WorkspaceLabel'

const SHOWN = 8

/** A project or scratch workspace and its conversations. */
export function ThreadGroup({ workspace, threads }: { workspace: WorkspaceRow; threads: ThreadRow[] }) {
  const [open, setOpen] = useState(true)
  const [all, setAll] = useState(false)
  const [settings, setSettings] = useState(false)
  const more = useThreads((s) => s.more[workspace.id] ?? false)
  const moreLoading = useThreads((s) => !!s.loading[workspace.id])
  const syncing = useThreads((s) => s.syncing)
  const t = useT()
  const m = t.shell.sidebar
  const scratch = workspace.kind === 'scratch'
  const rootTip = useTooltip({ label: workspace.name, hint: [workspace.githubUrl, workspace.rootPath].filter(Boolean).join(' · ') })
  const area = useAreaClass(workspace.id)
  const current = useOpenThreadId()
  const drafting = useNavigation((s) => s.screen.kind === 'draft' && s.screen.workspaceId === workspace.id)
  const selected = drafting || threads.some((t) => t.id === current)
  if (scratch && threads.length === 0) return null
  // Keep the current conversation and unanswered requests reachable beyond the first page.
  const visible = all ? threads : threads.filter((t, i) => i < SHOWN || t.id === current || needsUser(t.status))
  const waiting = open ? 0 : threads.filter((t) => t.id !== current && needsUser(t.status)).length
  const menu = async () => {
    const picked = await workspaceMenu({ settings: m.workspaceSettings, archive: m.archiveWorkspace }, scratch)
    if (picked === 'settings') setSettings(true)
    else if (picked === 'archive') void setArchived(workspace.id, true)
  }

  return (
    <section data-current={selected || undefined} className={cn('workspace-group mt-1 rounded-3xl p-0.5', scratch ? 'bg-canvas/60' : area)}>
      <div data-waiting={waiting || undefined} className="workspace-header group flex min-h-7 items-center py-1 gap-1 pr-0.5 pl-1.5">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-small font-semibold text-fg"
          {...(scratch ? {} : rootTip.trigger)}
        >
          <WorkspaceLabel workspace={workspace} stacked />
          <span className="ml-auto" />
          {!open && !waiting && <span className="shrink-0 font-medium text-fg-muted">{m.things(threads.length)}</span>}
          {waiting > 0 && <span className="shrink-0 self-center rounded-full bg-accent px-2 text-caption leading-5 font-semibold text-accent-fg">{m.areaWaiting(waiting)}</span>}
          <ChevronRight
            size={12}
            aria-hidden
            className={cn('shrink-0 self-center text-fg-muted opacity-0 transition duration-160 ease-standard group-hover:opacity-100', open && 'rotate-90')}
          />
        </button>
        {!scratch && rootTip.tooltip}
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
          {threads.length === 0 && !syncing && !moreLoading && <li className="flex h-8 items-center px-1.5 text-small text-fg-muted">{m.noThreads}</li>}
          {/* The threads read so far show 8 at first; past them, the next page is read. */}
          {threads.length > visible.length && <MoreButton onClick={() => setAll(true)}>{m.showMore(threads.length - visible.length)}</MoreButton>}
          {visible.length === threads.length && more && (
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
      <button type="button" onClick={onClick} disabled={loading} className="flex h-8 items-center gap-1.5 px-1.5 text-small font-medium text-fg-muted hover:text-fg disabled:opacity-60">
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
  const fresh = unread(thread)
  // Keep waiting and working visible on hover. Their menu opens on right click.
  const marked = needsUser(thread.status) || isWorking(thread.status)
  const menu = async () => {
    const picked = await threadMenu({ rename: s.renameThread, archive: s.archiveThread, delete: s.deleteThread })
    if (picked === 'rename') setRenaming(true)
    else if (picked === 'archive') void archiveThread(thread.id, true)
    else if (picked === 'delete' && confirm(s.deleteThreadConfirm(title))) void deleteThread(thread.id)
  }
  if (renaming) {
    return (
      <li className="flex h-9 items-center px-1">
        <TitleInput initial={thread.title} label={s.renameThread} className="h-7 w-full rounded-full px-2 text-ui" onSave={(t) => renameThread(thread.id, t)} onDone={() => setRenaming(false)} />
      </li>
    )
  }
  return (
    <li className="group relative" data-waiting={!active && needsUser(thread.status) ? 1 : undefined}>
      <button
        type="button"
        aria-current={active ? 'page' : undefined}
        onClick={() => void openThread(thread.id)}
        onDoubleClick={() => setRenaming(true)}
        onContextMenu={(e) => {
          e.preventDefault()
          void menu()
        }}
        className={cn(
          'thread-row flex h-9 w-full items-center gap-1.5 rounded-full px-1.5 text-left text-ui text-fg transition-colors duration-100 ease-standard',
          'focus-visible:inset-ring-3 focus-visible:inset-ring-focus focus-visible:outline-none',
          active ? 'bg-canvas font-semibold shadow-sm' : fresh ? 'font-semibold hover:bg-canvas/50' : 'font-medium hover:bg-canvas/50',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {!(active && marked) && (
          <ThreadIndicator
            thread={thread}
            fallback={
              <span className="text-caption text-fg-subtle tabular-nums" title={new Date(thread.updatedAt).toLocaleString(locale)}>
                {shortTime(m, locale, thread.updatedAt)}
              </span>
            }
          />
        )}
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
