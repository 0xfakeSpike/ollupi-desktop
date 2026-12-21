import type { ItemRow } from '@ollupi/protocol'
import { cn, IconButton, ProcessRow } from '@ollupi/ui'
import { Lightbulb, Pencil, Waypoints } from 'lucide-react'
import { editMessage, openThread } from '../../../domains/conversation'
import { useOpenThreadId } from '../../../domains/navigation'
import { useThreadRow } from '../../../domains/threads'
import { useT } from '../../../i18n'
import { duration, threadTitle } from '../../../i18n/format'
import { CopyButton, Markdown } from '../../common/Markdown'
import { Attachments } from './Attachments'
import { MessageTime } from './MessageTime'

/** editable: the thread's latest message, which can be taken back to the
 * box to edit (editMessage). */
export function UserMessage({ item, editable }: { item: ItemRow; editable?: boolean }) {
  const m = useT()
  const threadId = useOpenThreadId()
  const edit = editable && threadId && (
    <IconButton label={m.conversation.timeline.editMessage} size="sm" onClick={() => void editMessage(threadId, item)}>
      <Pencil size={14} />
    </IconButton>
  )
  // The message's buttons sit beside the bubble's foot, or under the files
  // of a message that has no text, shown while it is pointed at or focused.
  const actions = (
    <span className="scenic-actions flex opacity-0 transition-opacity duration-100 ease-standard group-focus-within:opacity-100 group-hover:opacity-100">
      {edit}
      {item.text && <CopyButton text={item.text} label={m.conversation.timeline.copyMessage} />}
    </span>
  )
  return (
    <div className="group flex flex-col items-end gap-2">
      {item.fromRadar && item.sentByThreadId ? <button className="text-small text-fg-muted" onClick={() => void openThread(item.sentByThreadId!)}>Radar ↗</button> : item.sentByThreadId && <SentBySuperAgent threadId={item.sentByThreadId} />}
      <Attachments attachments={item.attachments} />
      {item.text ? (
        <div className="flex max-w-full items-end gap-1">
          {actions}
          <div className="scenic-user selectable max-w-130 min-w-0 rounded-3xl rounded-br-md bg-surface px-4.5 py-3 text-body break-words whitespace-pre-wrap text-fg">{item.text}</div>
        </div>
      ) : (
        edit && actions
      )}
      {/* When it was sent, under it; shown always, as quiet meta. */}
      <MessageTime at={item.startedAt} className="-mt-1 pr-1 text-small text-fg-subtle tabular-nums" />
    </div>
  )
}

/** A message the Super Agent sent for the user: which of its conversations
 * sent it, and a way back there. */
function SentBySuperAgent({ threadId }: { threadId: string }) {
  const m = useT()
  const from = useThreadRow(threadId)
  return (
    <button
      type="button"
      onClick={() => void openThread(threadId)}
      className="flex max-w-full items-center gap-1.5 rounded-full text-small text-fg-subtle hover:text-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
    >
      <Waypoints size={14} className="shrink-0" aria-hidden />
      <span className="truncate">{m.conversation.timeline.sentBySuperAgent(from ? threadTitle(m, from) : undefined)}</span>
    </button>
  )
}

/** quiet: the text of a response that went on to call tools, which says
 * what the agent is about to do; it reads as part of the process. */
export function AgentMessage({ item, quiet }: { item: ItemRow; quiet?: boolean }) {
  const streaming = item.status === 'inProgress'
  if (!item.text && !streaming) return null
  return (
    <div className={cn(!quiet && 'scenic-answer', quiet ? 'markdown-quiet text-fg-muted' : 'text-fg', streaming && 'streaming-caret')}>
      <Markdown text={item.text ?? ''} streaming={streaming} />
    </div>
  )
}

export function Reasoning({ item }: { item: ItemRow }) {
  const thinking = item.status === 'inProgress'
  const m = useT()
  if (!thinking && !item.text) return null
  return (
    <ProcessRow
      icon={<Lightbulb size={14} />}
      title={
        <span className={cn(thinking && 'shimmer')}>
          {thinking ? m.conversation.items.thinking : m.conversation.items.thoughtFor(duration(m, item.startedAt, item.completedAt))}
        </span>
      }
    >
      {item.text && <div className="selectable text-ui whitespace-pre-wrap text-fg-muted">{item.text}</div>}
    </ProcessRow>
  )
}
