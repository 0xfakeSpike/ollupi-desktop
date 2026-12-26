import { activeTurn, awaitedReports, lastConnection, waitingFor, type Timeline } from '@ollupi/core'
import { Badge, Button, cn, Details, IconButton, ListSkeleton, Loader, useTooltip } from '@ollupi/ui'
import { ArchiveRestore, ArrowDown, ArrowLeft, Box, RotateCw, Timer, TriangleAlert } from 'lucide-react'
import { useUserPolicy } from '../../domains/settings'
import { interrupt, openThread, retryThread, sendMessage, updateThreadPermissions, useThreadReading, useTimeline } from '../../domains/conversation'
import { defaultEnvironment, providerName, useEnvironment, useEnvironments } from '../../domains/environments'
import { openPanel, useNavigation, usePanel } from '../../domains/navigation'
import { usePresenceContext, useSpent } from '../../domains/presence'
import { archiveThread, renameThread, useThreadRow } from '../../domains/threads'
import { useCheckoutRoot, useWorkspace } from '../../domains/workspaces'
import { useEffect, useState } from 'react'
import { useT } from '../../i18n'
import { spentTime, threadTitle, workspaceCaption } from '../../i18n/format'
import { useAreaClass } from '../common/useAreaClass'
import { TitleInput } from '../common/TitleInput'
import { useStickToBottom } from '../common/useStickToBottom'
import { ApprovalPicker } from './ApprovalPicker'
import { BrowserPanel } from './BrowserPanel'
import { Composer } from './Composer'
import { ContextPanel } from './ContextPanel'
import { ModelPicker } from './ModelPicker'
import { PermissionsPanel } from './PermissionsPanel'
import { PanelLeaving } from './SidePanel'
import { usePanelTransition } from './usePanelTransition'
import { TodosPanel } from './TodosPanel'
import { TimelineView } from './TimelineView'
import { useWaitingOutOfView } from './useWaitingOutOfView'
import { PanelButtons } from './PanelButtons'
import { WorkspacePanel } from './WorkspacePanels'
import { ToastHost } from '../common/Toasts'

export function ConversationScreen({ threadId }: { threadId: string }) {
  const timeline = useTimeline(threadId)
  const summary = useThreadRow(threadId)
  const reading = useThreadReading(threadId)
  const thread = timeline?.thread ?? summary
  const savedWorkspace = useWorkspace(thread?.workspaceId)
  const area = useAreaClass(savedWorkspace?.id)
  // Where the thread runs, its workspace's environment: the user's first
  // environment keeps quiet, another says which it is.
  const environment = useEnvironment(thread?.environmentId ?? savedWorkspace?.environmentId)
  const fallback = useEnvironments((s) => defaultEnvironment(s.list))
  const environmentId = thread?.environmentId ?? savedWorkspace?.environmentId ?? fallback?.id
  const running = timeline && activeTurn(timeline)
  const rootPath = useCheckoutRoot(savedWorkspace, environmentId, !!timeline?.items.length, !!running)
  const workspace = savedWorkspace && { ...savedWorkspace, environmentId: environmentId ?? '', rootPath }
  const parent = thread?.parentThreadId
  // A subagent works on its parent's task, so its later turns would report
  // nowhere: it is read-only here, and talk goes through the parent.
  const reporting = !!parent
  const hub = workspace?.kind === 'hub'
  // ollupi takes no messages in an archived thread (threadArchived).
  const archived = !!thread?.archivedAt
  const [renaming, setRenaming] = useState(false)
  const screen = useNavigation((s) => s.screen)
  const { ref, atBottom, scrollToBottom } = useStickToBottom<HTMLDivElement>(screen)
  const panel = usePanel()
  const { shown, leaving } = usePanelTransition(panel)
  const m = useT()
  const agentPolicy = useUserPolicy()
  const latestTip = useTooltip({ label: m.conversation.screen.scrollToLatest })
  const renameTip = useTooltip({ label: m.conversation.screen.rename })
  const rootTip = useTooltip({ label: workspace ? workspaceCaption(m, workspace) : '', hint: workspace?.rootPath })
  const providers = useEnvironments((s) => s.providers)
  const machineTip = useTooltip({ label: environment ? providerName(environment.provider, providers) : '' })
  const spentTip = useTooltip({ label: m.conversation.screen.spentHint })
  // The main process counts the time this conversation is in front with someone
  // at the computer; the figure is read from the backend it writes to.
  usePresenceContext(thread ? { threadId, workspaceId: thread.workspaceId } : null)
  const spent = useSpent(threadId, summary?.createdAt)
  const waiting = useWaitingOutOfView(ref, threadId)
  useEscapeStops(threadId, !!running && waiting.count === 0 && !waiting.mounted)
  const wolf = useWolfStatus(timeline, waiting.mounted, waiting.reveal)

  return (
    <div className="@container/screen relative flex h-full">
      {/* The screen's column: a region (@ollupi/ui region.ts) whose menus,
          tooltips and notices stay out of the panels beside it. */}
      <div data-region className="@container/column relative flex min-w-0 flex-1 flex-col">
        {/* Where you are first: the area's colour and name, then the title; on the
            right the time spent here and the tools. */}
        <header className="drag @container flex h-16 shrink-0 items-center gap-2.5 px-5">
          {parent && (
            <IconButton label={m.conversation.screen.back} size="sm" onClick={() => void openThread(parent)}>
              <ArrowLeft size={14} />
            </IconButton>
          )}
          {workspace && (
            <>
              <span
                className={cn('flex h-7 max-w-32 @2xl:max-w-44 @4xl:max-w-56 shrink-0 items-center gap-1.5 rounded-full pr-3 pl-2.5 text-small font-semibold text-fg', area)}
                {...rootTip.trigger}
              >
                <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-ink" />
                <span className="truncate">{workspaceCaption(m, workspace)}</span>
              </span>
              {rootTip.tooltip}
            </>
          )}
          {renaming && thread ? (
            <TitleInput
              initial={thread.title}
              label={m.conversation.screen.rename}
              className="h-8 min-w-0 flex-1 px-3 text-title"
              onSave={(title) => renameThread(threadId, title)}
              onDone={() => setRenaming(false)}
            />
          ) : thread && !reporting ? (
            // Renaming is for the threads the person has; a reporting subagent's is named by its task.
            <>
              <button
                type="button"
                onClick={() => setRenaming(true)}
                className="min-w-16 truncate rounded-lg px-1.5 py-0.5 -my-0.5 text-title text-fg hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
                {...renameTip.trigger}
              >
                {threadTitle(m, thread)}
              </button>
              {renameTip.tooltip}
            </>
          ) : (
            <h1 className="min-w-0 truncate px-1.5 text-title text-fg">{thread ? threadTitle(m, thread) : m.conversation.screen.untitled}</h1>
          )}
          {parent && <Badge>{m.conversation.screen.subagent}</Badge>}
          {environment && environment.id !== fallback?.id && (
            <>
              <span className="flex min-w-0 items-center gap-1 text-small text-fg-subtle" {...machineTip.trigger}>
                <Box size={14} className="shrink-0" aria-hidden />
                <span className="truncate">{environment.name}</span>
              </span>
              {machineTip.tooltip}
            </>
          )}
          {spent !== undefined && spent > 0 && (
            <>
              <span className="hidden shrink-0 items-center gap-1 text-small text-fg-subtle tabular-nums @2xl:flex" {...spentTip.trigger}>
                <Timer size={14} className="shrink-0" />
                {spentTime(m, spent)}
              </span>
              {spentTip.tooltip}
            </>
          )}
          <div className="flex-1" />
          <PanelButtons workspace={!!workspace} hub={hub} thread={thread ? threadId : undefined} />
        </header>

        <div className="relative min-h-0 flex-1">
          <div aria-hidden className="progressive-blur-top" />
          <div ref={ref} className="scroll-centered fade-edges h-full overflow-y-auto">
            {timeline ? (
              <>
                {/* The page read after a reconnect: what is shown stays, and
                    this says it is being brought up to date. */}
                {reading.loading && (
                  <div className="mx-auto w-full max-w-thread px-6 pt-6">
                    <Loader label={m.conversation.screen.loading} />
                  </div>
                )}
                <TimelineView timeline={timeline} workspace={workspace} />
              </>
            ) : (
              <ThreadReading threadId={threadId} error={reading.error} />
            )}
          </div>
          <div aria-hidden className="progressive-blur-bottom" />
          {waiting.hidden ? (
            <button
              type="button"
              onClick={waiting.reveal}
              className="absolute bottom-3 left-1/2 flex h-8 -translate-x-1/2 animate-enter items-center gap-1.5 rounded-lg bg-raised px-3 text-ui font-medium text-accent shadow-md transition-colors duration-100 ease-standard hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none motion-reduce:animate-fade"
            >
              {m.conversation.screen.requestsWaiting(Math.max(1, waiting.count))}
              <ArrowDown size={14} className={waiting.above ? 'rotate-180' : undefined} />
            </button>
          ) : !atBottom && (
            <>
              <button
                type="button"
                aria-label={m.conversation.screen.scrollToLatest}
                onClick={() => scrollToBottom(true)}
                className="absolute bottom-3 left-1/2 flex size-8 -translate-x-1/2 animate-enter items-center justify-center rounded-full bg-raised text-fg-muted shadow-md transition-colors duration-100 ease-standard hover:text-fg motion-reduce:animate-fade"
                {...latestTip.trigger}
              >
                <ArrowDown size={16} />
              </button>
              {latestTip.tooltip}
            </>
          )}
          {/* Above the message box, so the box cannot paint over it. */}
          <ToastHost />
        </div>

        {archived ? (
          <div className="flex items-center justify-center gap-3 px-6 pb-5 text-small text-fg-subtle">
            {m.conversation.screen.archived}
            <Button size="sm" icon={<ArchiveRestore size={14} />} onClick={() => void archiveThread(threadId, false)}>
              {m.conversation.screen.restore}
            </Button>
          </div>
        ) : reporting ? (
          // A reporting subagent works on the task its parent gave it and
          // reports back there; a turn of its own would report nowhere.
          <p className="px-6 pb-5 text-center text-small text-fg-subtle">
            {m.conversation.screen.subagentNote}
          </p>
        ) : (
          <Composer
            draft={threadId}
            placeholder={running ? m.conversation.screen.addToTurn : m.conversation.screen.reply}
            running={!!running}
            answering={waiting.mounted && !waiting.hidden}
            wolfPose={wolf?.pose}
            wolfStatus={wolf?.label}
            wolfTone={wolf?.tone}
            onWolfStatusClick={wolf?.onClick}
            disabled={!timeline}
            onSubmit={(message, mode) => sendMessage(threadId, message, mode)}
            onStop={() => void interrupt(threadId)}
            toolbar={
              <>
                <ModelPicker inherited={timeline && lastConnection(timeline)} />
                {thread && (
                  <ApprovalPicker
                    value={thread.settings.approvalPolicy}
                    inherited={workspace?.settings.approvalPolicy ?? agentPolicy}
                    from={workspace ? m.settings.permissions.fromWorkspace : m.settings.permissions.fromAgent}
                    // The thread's own rules stay; only its policy changes, or goes to inherit.
                    onChange={(p) => void updateThreadPermissions(thread.id, { permissions: thread.settings.permissions, ...(p ? { approvalPolicy: p } : {}) })}
                    onRules={() => openPanel('permissions')}
                  />
                )}
              </>
            }
          />
        )}
      </div>
      {/* Each conversation has its own tab. A closed one stays for its exit. */}
      <PanelLeaving.Provider value={leaving}>
        {shown === 'browser' && <BrowserPanel key={threadId} thread={threadId} />}
        {shown && workspace && <WorkspacePanel workspace={workspace} environment={environment ?? fallback} />}
        {shown === 'todos' && hub && workspace && <TodosPanel />}
        {shown === 'permissions' && thread && !reporting && <PermissionsPanel thread={thread} />}
        {shown === 'context' && <ContextPanel timeline={timeline} />}
      </PanelLeaving.Provider>
    </div>
  )
}

/** Esc stops the running turn, as the stop button does, from the message box
 * or anywhere on the screen outside a field, menu or dialog that has its
 * own use for it. Not while a card waits for the person: there Esc declines
 * or leaves the card alone. */
function useEscapeStops(threadId: string, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      const el = e.target instanceof Element ? e.target : null
      if (el?.closest('[role="dialog"], [role="menu"], [role="listbox"], [data-overlay]')) return
      if (el instanceof HTMLInputElement || (el instanceof HTMLTextAreaElement && !el.closest('[data-composer]'))) return
      e.preventDefault()
      void interrupt(threadId)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [threadId, enabled])
}

/** Derives the live 3D wolf pose and status capsule directly from the
 *  conversation timeline — replacing the standalone StatusLine row. */
function useWolfStatus(
  timeline: Timeline | undefined,
  waitingMounted: boolean,
  onRevealWaiting: () => void,
): { pose: 'sit' | 'think' | 'trot' | 'alert'; label?: string; tone?: 'normal' | 'waiting'; onClick?: () => void } | undefined {
  const status = useThreadRow(timeline?.thread.id ?? '')?.status
  const m = useT()
  if (!timeline) return undefined
  const turn = activeTurn(timeline)
  if (!turn) return { pose: 'sit' }
  const waiting = waitingFor(timeline, status)
  if (waiting) {
    return {
      pose: 'alert',
      label: waiting === 'approval' ? m.conversation.screen.waitingApproval : m.conversation.screen.waitingAnswer,
      tone: 'waiting',
      onClick: waitingMounted ? onRevealWaiting : undefined,
    }
  }
  const awaited = awaitedReports(timeline)
  if (awaited) {
    return {
      pose: 'think',
      label: m.conversation.screen.awaiting(awaited.subagents, awaited.tasks),
      tone: 'normal',
    }
  }
  const own = timeline.items.filter((it) => it.turnId === turn.id)
  const latest = own[own.length - 1]
  const thinking = !latest || latest.type === 'userMessage' || latest.type === 'reasoning'
  return {
    pose: thinking ? 'think' : 'trot',
    label: thinking ? m.conversation.items.thinking : m.conversation.screen.working,
    tone: 'normal',
  }
}

/** What stands where the timeline will be while its page is on the way, or
 * in its place when the page could not be read: the room it takes, the verb,
 * and a way to ask again. Nothing for the first 300ms, so a page that was
 * quick to read does not flash (DESIGN.md 3.8). */
function ThreadReading({ threadId, error }: { threadId: string; error: string | undefined }) {
  const m = useT()
  const shown = useShownAfter(300)
  if (!shown) return null
  if (error) {
    return (
      <div className="mx-auto flex w-full max-w-thread flex-col gap-5 px-6 pt-10">
        <div className="flex items-center gap-2">
          <TriangleAlert size={16} className="shrink-0 text-danger" />
          <h2 className="text-ui font-semibold text-fg">{m.conversation.screen.loadFailed}</h2>
        </div>
        <p className="text-small text-fg-muted">{m.conversation.screen.loadFailedHint}</p>
        <div>
          <RetryRead threadId={threadId} />
        </div>
        <Details summary={<span className="text-small text-fg-subtle">{m.common.details}</span>}>
          <p className="selectable mt-1 max-h-40 overflow-auto rounded-xl bg-surface px-4 py-3 font-mono text-small break-all whitespace-pre-wrap text-fg-muted">{error}</p>
        </Details>
      </div>
    )
  }
  return (
    <div className="mx-auto flex w-full max-w-thread flex-col gap-6 px-6 pt-10" aria-busy>
      <ListSkeleton rows={3} row="h-16 rounded-2xl" />
      <Loader label={m.conversation.screen.loading} />
    </div>
  )
}

function RetryRead({ threadId }: { threadId: string }) {
  const m = useT()
  const [retrying, setRetrying] = useState(false)
  const retry = () => {
    setRetrying(true)
    void retryThread(threadId).finally(() => setRetrying(false))
  }
  return (
    <Button size="sm" icon={<RotateCw size={14} />} loading={retrying} onClick={retry}>
      {m.common.retry}
    </Button>
  )
}

/** Whether ms has passed since this first showed: what waits less than that
 * is not said to be waiting. */
function useShownAfter(ms: number): boolean {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), ms)
    return () => clearTimeout(timer)
  }, [ms])
  return shown
}
