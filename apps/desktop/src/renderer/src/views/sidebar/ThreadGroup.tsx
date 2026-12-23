import { needsUser, unread } from '@ollupi/core'
import type { ThreadRow, WorkspaceRow } from '@ollupi/protocol'
import { cn, IconButton, ListSkeleton, Spinner, useTooltip } from '@ollupi/ui'
import { Archive, ChevronRight, Ellipsis, Folder, FolderClosed, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { openThread } from '../../domains/conversation'
import { go, useOpenThreadId } from '../../domains/navigation'
import { archiveThread, deleteThread, loadMoreThreads, renameThread, threadMenu, useThreads, workspaceMenu } from '../../domains/threads'
import { setArchived } from '../../domains/workspaces'
import { useLocale, useT } from '../../i18n'
import { threadTitle, workspaceName } from '../../i18n/format'
import { TitleInput } from '../common/TitleInput'
import { WorkspaceSettingsDialog } from '../settings/WorkspaceSettingsDialog'
import { SidebarIndicator } from './SidebarIndicator'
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
  const name = workspaceName(t, workspace)
  const rootTip = useTooltip({
    label: `${name} ${m.things(threads.length)}${more ? '+' : ''}`,
    hint: [workspace.githubUrl, workspace.rootPath].filter(Boolean).join(' · '),
  })
  if (scratch && threads.length === 0) return null
  const visible = all ? threads : threads.slice(0, SHOWN)
  const waiting = threads.filter((t) => needsUser(t.status)).length
  const menu = async () => {
    const picked = await workspaceMenu({ settings: m.workspaceSettings, archive: m.archiveWorkspace }, scratch)
    if (picked === 'settings') setSettings(true)
    else if (picked === 'archive') void setArchived(workspace.id, true)
  }

  return (
    <section className="mb-3">
      <div className="group flex h-8.25 items-center rounded-lg pr-0.75 hover:bg-hover">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          onContextMenu={(e) => {
            e.preventDefault()
            void menu()
          }}
          aria-expanded={open}
          className="flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-lg pl-2 text-left text-ui font-semibold"
          {...rootTip.trigger}
        >
          <span className="shrink-0 text-fg-muted group-hover:hidden">
            {open ? <Folder size={16} aria-hidden /> : <FolderClosed size={16} aria-hidden />}
          </span>
          <ChevronRight size={16} aria-hidden className={cn('hidden shrink-0 text-fg-muted group-hover:block', open && 'rotate-90')} />
          <WorkspaceLabel workspace={workspace} />
          {!open && waiting > 0 && (
            <span aria-label={m.areaWaiting(waiting)} className="shrink-0 rounded-md bg-accent-soft px-1.5 text-caption font-semibold text-accent">
              {waiting}
            </span>
          )}
        </button>
        {rootTip.tooltip}
        <div className="hidden group-focus-within:flex group-hover:flex">
          <IconButton label={m.newThreadIn(name)} size="sm" onClick={() => go({ kind: 'draft', workspaceId: workspace.id })}>
            <Plus size={14} />
          </IconButton>
          <IconButton label={m.workspaceMenu} size="sm" aria-haspopup="menu" onClick={() => void menu()}>
            <Ellipsis size={14} />
          </IconButton>
        </div>
      </div>
      {open && (
        <ul>
          {visible.map((t) => (
            <ThreadEntry key={t.id} thread={t} />
          ))}
          {threads.length === 0 && (syncing || moreLoading) && (
            <li className="px-1 py-1">
              <ListSkeleton rows={3} />
            </li>
          )}
          {threads.length === 0 && !syncing && !moreLoading && <li className="flex h-8 items-center pl-8 text-small text-fg-muted">{m.noThreads}</li>}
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
      <button type="button" onClick={onClick} disabled={loading} className="flex h-8 items-center gap-1.5 pl-8 text-small font-medium text-fg-muted hover:text-fg disabled:opacity-60">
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
  const menu = async () => {
    const picked = await threadMenu({ rename: s.renameThread, archive: s.archiveThread, delete: s.deleteThread })
    if (picked === 'rename') setRenaming(true)
    else if (picked === 'archive') void archiveThread(thread.id, true)
    else if (picked === 'delete' && confirm(s.deleteThreadConfirm(title))) void deleteThread(thread.id)
  }
  if (renaming) {
    return (
      <li className="flex h-8 items-center pr-1 pl-6">
        <TitleInput initial={thread.title} label={s.renameThread} className="h-7 w-full rounded-lg px-2 text-ui" onSave={(t) => renameThread(thread.id, t)} onDone={() => setRenaming(false)} />
      </li>
    )
  }
  return (
    <li className={cn('group flex h-8 items-center rounded-lg', active ? 'bg-selected' : 'hover:bg-hover')}>
      <button
        type="button"
        aria-current={active ? 'page' : undefined}
        title={`${title} · ${new Date(thread.updatedAt).toLocaleString(locale)}`}
        onClick={() => void openThread(thread.id)}
        onDoubleClick={() => setRenaming(true)}
        onContextMenu={(e) => {
          e.preventDefault()
          void menu()
        }}
        className={cn(
          'flex h-full min-w-0 flex-1 items-center gap-1.25 rounded-lg pr-2 pl-8 text-left text-ui',
          active || fresh ? 'font-semibold text-fg' : 'font-normal text-fg-muted hover:text-fg',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <SidebarIndicator thread={thread} />
      </button>
      <div className="hidden pr-0.75 group-focus-within:flex group-hover:flex">
        <IconButton label={s.archiveThread} size="sm" onClick={() => void archiveThread(thread.id, true)}>
          <Archive size={13} />
        </IconButton>
        <IconButton label={s.threadMenu} size="sm" aria-haspopup="menu" onClick={() => void menu()}>
          <Ellipsis size={13} />
        </IconButton>
      </div>
    </li>
  )
}
