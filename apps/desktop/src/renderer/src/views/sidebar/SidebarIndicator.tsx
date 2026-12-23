import { isWorking, needsUser } from '@ollupi/core'
import type { ThreadRow } from '@ollupi/protocol'
import { CircleDashed } from 'lucide-react'
import { useT } from '../../i18n'
import { ThreadIndicator } from '../common/ThreadIndicator'

/** Leave room for the title and use the shared outcome lookup for idle threads. */
export function SidebarIndicator({ thread }: { thread: ThreadRow }) {
  const m = useT().shell.sidebar
  if (needsUser(thread.status)) {
    const reason = thread.status === 'waitingOnApproval' ? m.awaitingApproval : m.awaitingInput
    return <span role="img" aria-label={reason} title={reason} className="mx-1 size-1.5 shrink-0 rounded-full bg-accent" />
  }
  if (isWorking(thread.status)) {
    return (
      <span role="img" aria-label={m.working} title={m.working} className="shrink-0 text-fg-muted">
        <CircleDashed size={14} aria-hidden />
      </span>
    )
  }
  return <ThreadIndicator thread={thread} />
}
