// A timeline as turns: what started each turn, its items, and how it ended.
// Items are drawn by ItemView; a turn reads as core's layoutTurn: the
// person's words, the process (Process) and the answer.

import type { WorkspaceRow } from '@ollupi/protocol'
import { groupByTurn, layoutTurn, queuedTurns, summarizeProcess, turnActive, turnMessages, turnStartedAt, type Timeline, type TurnGroup, type TurnPart } from '@ollupi/core'
import type { ItemRow, TurnRow } from '@ollupi/protocol'
import { Button, Callout, cn, EmptyState } from '@ollupi/ui'
import { CalendarClock, ChevronDown, ChevronRight, Clock, Layers, RotateCcw, Square } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { loadOlder, retryTurn } from '../../domains/conversation'
import { useCron } from '../../domains/cron'
import { focusItem, useNavigation } from '../../domains/navigation'
import { useT } from '../../i18n'
import { duration, usageLine } from '../../i18n/format'
import { markFound } from '../common/found'
import { CopyButton } from '../common/Markdown'
import { Attachments } from './items/Attachments'
import { ItemView } from './items/ItemView'
import { ThreadWorkspace } from '../common/FileLink'
import { Process } from './Process'
import { ResultFiles } from './ResultFiles'
import { Wolf } from '../common/Wolf'
import { MessageTime } from './items/MessageTime'
import { CurrentTimeline } from './CurrentTimeline'
import { instructionOf, scheduledRuns } from './scheduledRuns'
import { useTimelineMessages } from './timelineMessages'

export function TimelineView({ timeline, workspace }: { timeline: Timeline; workspace?: WorkspaceRow }) {
  const threadId = timeline.thread.id
  const queued = queuedTurns(timeline)
  const partial = timeline.hasMore ? timeline.items[0]?.turnId : undefined
  // A turn behind the one under way shows as its waiting messages.
  const runs = useMemo(() => {
    const waiting = new Set(queuedTurns(timeline).map((t) => t.id))
    return scheduledRuns(groupByTurn(timeline).filter((g) => !waiting.has(g.turn.id)), partial)
  }, [timeline, partial])
  // Only the latest message can be taken back to edit; a queued one is later.
  const latest = queued.length ? undefined : timeline.items.findLast((i) => i.type === 'userMessage')?.id
  const jobNames = useJobNames()
  const m = useT()
  useFocusedItem(timeline)

  return (
    <CurrentTimeline.Provider value={timeline}>
    <ThreadWorkspace.Provider value={workspace}>
      <div className="mx-auto flex w-full max-w-thread flex-col gap-8 px-6 pt-8 pb-10">
        {timeline.hasMore && <LoadOlder threadId={threadId} />}
        {runs.length === 0 && queued.length === 0 && (
          <EmptyState icon={<Wolf pose="sit" className="size-16" />} title={m.conversation.timeline.empty}>
            {m.conversation.timeline.emptyHint}
          </EmptyState>
        )}
        {runs.map((run, i) => (
          <TimelineRun
            key={run[0]!.turn.id}
            run={run}
            timeline={timeline}
            jobName={jobNames(run[0]!.turn)}
            latest={latest}
            last={i === runs.length - 1 && queued.length === 0 && !timeline.thread.archivedAt && !timeline.thread.parentThreadId}
          />
        ))}
        {queued.map((t) => (
          <QueuedTurn key={t.id} turn={t} messages={turnMessages(timeline, t.id)} jobName={jobNames(t)} />
        ))}
      </div>
    </ThreadWorkspace.Provider>
    </CurrentTimeline.Provider>
  )
}

/** Brings the item a search led to into view, once it is loaded, and marks
 * it for a moment. */
function useFocusedItem(timeline: Timeline): void {
  const focus = useNavigation((s) => s.focus)
  const threadId = timeline.thread.id
  const loaded = !!focus && focus.threadId === threadId && timeline.items.some((i) => i.id === focus.itemId)
  useEffect(() => {
    if (!loaded || !focus) return
    // After the frame that lays the item out.
    const frame = requestAnimationFrame(() => {
      focusItem(undefined)
      markFound(document.querySelector(`[data-item-id="${CSS.escape(focus.itemId)}"]`)?.firstElementChild)
    })
    return () => cancelAnimationFrame(frame)
  }, [loaded, focus])
}

/** Names of the scheduled tasks that started turns: the turn stores only
 * the task's id, and a deleted task has no name left. */
function useJobNames(): (turn: TurnRow) => string | undefined {
  const jobs = useCron((s) => s.jobs)
  const someJob = useT().conversation.timeline.someJob
  return (turn) => (turn.cronJobId ? (jobs?.find((j) => j.id === turn.cronJobId)?.name ?? someJob) : undefined)
}

function LoadOlder({ threadId }: { threadId: string }) {
  const [loading, setLoading] = useState(false)
  const m = useT()
  return (
    <div className="flex justify-center">
      <Button
        size="sm"
        variant="ghost"
        loading={loading}
        onClick={() => {
          setLoading(true)
          void loadOlder(threadId).finally(() => setLoading(false))
        }}
      >
        {m.conversation.timeline.loadOlder}
      </Button>
    </div>
  )
}

interface RunProps {
  run: TurnGroup[]
  timeline: Timeline
  jobName: string | undefined
  latest: string | undefined
  last: boolean
}

function TimelineRun({ run, timeline, jobName, latest, last }: RunProps) {
  const words = useTimelineMessages()
  const newest = run.at(-1)!
  const focused = useNavigation(({ focus }) => !!focus && run.some((group) => group !== newest && group.items.some((i) => i.id === focus.itemId)))
  const [expanded, setExpanded] = useState(false)
  // Keep the item mounted after useFocusedItem has spent the search target.
  useLayoutEffect(() => {
    if (focused) setExpanded(true)
  }, [focused])
  const visible = expanded || focused ? run : [newest]
  return (
    <>
      {run.length > 1 && (
        <button
          type="button"
          aria-expanded={expanded || focused}
          onClick={() => setExpanded(!expanded)}
          className="-mb-5 flex max-w-full flex-wrap items-center gap-1.5 self-start rounded-md text-small text-fg-muted hover:text-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
        >
          <Layers size={14} aria-hidden />
          {words.repeated(run.length)}
          <MessageTime at={run[0]!.turn.completedAt} />–<MessageTime at={newest.turn.completedAt} />
          <ChevronRight size={14} aria-hidden className={cn(expanded && 'rotate-90')} />
        </button>
      )}
      {visible.map((group) => (
        <TurnSection
          key={group.turn.id}
          group={group}
          startedAt={turnStartedAt(timeline, group.turn)}
          jobName={jobName}
          partial={timeline.hasMore && timeline.items[0]?.turnId === group.turn.id}
          latest={latest}
          last={group === newest && last}
        />
      ))}
    </>
  )
}

function TurnSection({ group, startedAt, jobName, latest, last, partial }: Omit<RunProps, 'run' | 'timeline'> & { group: TurnGroup; startedAt?: string; partial: boolean }) {
  const { turn, items } = group
  const parts = useMemo(() => layoutTurn(items), [items])
  const ended = !turnActive(turn.status)
  const answered = parts.some((p) => p.kind === 'answer')
  // The answer once the turn is over, as written (Markdown), to copy.
  const answer = ended ? parts.flatMap((p) => (p.kind === 'answer' && p.item.text ? [p.item.text] : [])).join('\n\n') : ''
  const m = useT()
  // Once it is over, the result comes first: the answer and the files it
  // made, then the one line that folds how it got there. A turn that was
  // steered keeps its order, as its steps belong between its messages.
  const shown = useMemo(() => (ended && answered ? resultFirst(parts) : parts), [parts, ended, answered])
  const changed = useMemo(() => (ended ? summarizeProcess(items).changedPaths : []), [items, ended])
  const instruction = jobName && !partial ? instructionOf(group) : undefined
  const [expanded, setExpanded] = useState(false)
  const focused = useNavigation((s) => !!instruction && s.focus?.itemId === instruction.id)
  useLayoutEffect(() => {
    if (focused) setExpanded(true)
  }, [focused])
  const showInstruction = expanded || focused
  return (
    <section className="group/turn flex min-w-0 flex-col gap-4">
      {jobName && <ScheduledBy name={jobName} at={turn.queuedAt} expanded={showInstruction} toggle={instruction && (() => setExpanded(!expanded))} />}
      {shown.map((p) =>
        p.kind === 'process' ? (
          <Process key={p.items[0]!.id} items={p.items} ended={ended} answered={answered} endedAt={turn.completedAt ?? undefined} />
        ) : p.item === instruction && !showInstruction ? null : (
          // Takes no box, so the section's gap stays; a search finds the item by it.
          <div key={p.item.id} data-item-id={p.item.id} className="contents">
            <ItemView item={p.item} editable={p.item.id === latest} />
            {p.kind === 'answer' && <ResultFiles paths={changed} />}
          </div>
        ),
      )}
      {!answered && <ResultFiles paths={changed} />}
      <TurnOutcome turn={turn} startedAt={startedAt} messages={turnMessages(group, turn.id)} retry={last} copy={answer ? <CopyButton text={answer} label={m.conversation.timeline.copyAnswer} /> : null} />
    </section>
  )
}

/** One message, its process, its answer: the answer moves ahead of the
 * process. Anything else stays as it happened. */
function resultFirst(parts: TurnPart[]): TurnPart[] {
  if (parts.length !== 3) return parts
  const [message, process, answer] = parts
  return message!.kind === 'message' && process!.kind === 'process' && answer!.kind === 'answer' ? [message!, answer!, process!] : parts
}

function ScheduledBy({ name, at, expanded, toggle }: { name: string; at?: string; expanded?: boolean; toggle?: () => void }) {
  const m = useT()
  const words = useTimelineMessages()
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-small text-fg-muted">
      <CalendarClock size={14} aria-hidden />
      <span className="min-w-0 truncate" title={name}>{m.conversation.timeline.sentBy(name)}</span>
      <MessageTime at={at} />
      {toggle && (
        <button type="button" aria-expanded={expanded} onClick={toggle} className="ml-auto flex items-center gap-1 rounded-md hover:text-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none">
          {expanded ? words.hideInstructions : words.showInstructions}
          <ChevronDown size={14} aria-hidden className={cn(expanded && 'rotate-180')} />
        </button>
      )}
    </div>
  )
}

/** How the turn ended, led by the copy button for its answer when it has one.
 * The thread's last turn, when it failed, can be sent again. */
function TurnOutcome({ turn, startedAt, messages, copy, retry }: { turn: TurnRow; startedAt: string | undefined; messages: ItemRow[]; copy: ReactNode; retry: boolean }) {
  const m = useT()
  // The 24px button keeps to the line's height and its icon to the column's edge.
  const lead = copy && <span className="-my-1 -ml-1.5 flex">{copy}</span>
  const at = <MessageTime at={turn.completedAt} />
  switch (turn.status) {
    case 'failed':
      return (
        <>
          <div className="flex items-center gap-1.5 text-small">
            {at}
            {lead}
          </div>
          <Callout tone="danger">
            <div className="flex items-start gap-3">
              <span className="selectable min-w-0 flex-1">{turn.error || m.conversation.timeline.failed}</span>
              {retry && <RetryButton turn={turn} messages={messages} />}
            </div>
          </Callout>
        </>
      )
    case 'interrupted':
      return (
        <div className="flex items-center gap-1.5 text-small text-fg-subtle">
          {at}
          {at && <span aria-hidden>·</span>}
          {lead}
          <Square size={10} fill="currentColor" aria-hidden /> {m.conversation.timeline.stopped(turn.error)}
        </div>
      )
    case 'completed': {
      const usage = usageLine(m, turn.usage)
      const facts = [turn.model.connection, startedAt && turn.completedAt && duration(m, startedAt, turn.completedAt), usage].filter(Boolean)
      // Which model, how long, how much: one step further, shown while the
      // turn is pointed at or focused (PRODUCT.md, principle 0).
      return (
        <div className="-mt-2 -mb-5 flex flex-wrap items-center gap-1.5 text-small text-fg-subtle tabular-nums opacity-0 transition-opacity duration-100 group-focus-within/turn:opacity-100 group-hover/turn:opacity-100">
          {lead}
          {at}
          {facts.length > 0 && <span className="break-words">{facts.join(' · ')}</span>}
        </div>
      )
    }
    case 'queued':
    case 'inProgress':
      return null
  }
}

function RetryButton({ turn, messages }: { turn: TurnRow; messages: ItemRow[] }) {
  const [sending, setSending] = useState(false)
  const m = useT()
  return (
    <Button
      size="sm"
      icon={<RotateCcw size={14} />}
      loading={sending}
      className="-my-0.5"
      onClick={() => {
        setSending(true)
        void retryTurn(turn.threadId, messages).finally(() => setSending(false))
      }}
    >
      {m.conversation.timeline.retry}
    </Button>
  )
}

/** A turn behind the one under way: the messages it will answer together,
 * those sent while the conversation was busy. */
function QueuedTurn({ messages, jobName }: { turn: TurnRow; messages: ItemRow[]; jobName: string | undefined }) {
  const m = useT()
  return (
    <div className="flex flex-col items-end gap-1">
      {jobName && <ScheduledBy name={jobName} />}
      {messages.map((message) => (
        <div key={message.id} data-item-id={message.id} className="flex flex-col items-end gap-1">
          <Attachments attachments={message.attachments} className="opacity-70" />
          {message.text && (
            <div className="max-w-[89%] rounded-2xl rounded-br-md border border-dashed border-line-strong px-4 py-2.5 text-body break-words whitespace-pre-wrap text-fg-muted">{message.text}</div>
          )}
        </div>
      ))}
      <span className="flex items-center gap-1 text-small text-fg-subtle">
        <Clock size={14} /> {m.conversation.timeline.queued}
      </span>
    </div>
  )
}
