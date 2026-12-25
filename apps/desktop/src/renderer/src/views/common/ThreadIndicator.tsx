import { isWorking, needsUser, unread } from '@ollupi/core'
import type { ThreadRow } from '@ollupi/protocol'
import { cn } from '@ollupi/ui'
import { CircleAlert } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { readOutcome, useOutcomes } from '../../domains/threadOutcomes'
import { useConnection } from '../../gateway/connection'
import { useT } from '../../i18n'

/** Only visible, idle rows need a historical outcome. Live replies are
 * already covered by turn/changed, even for conversations never opened. */
export function ThreadIndicator({ thread, fallback }: { thread: ThreadRow; fallback?: ReactNode }) {
  const m = useT()
  const s = m.shell.sidebar
  const { id, repliedAt, status } = thread
  const ref = useRef<HTMLSpanElement>(null)
  const connected = useConnection((state) => state.gateway === 'connected')
  const outcome = useOutcomes((state) => state[id])
  const known = !!repliedAt && outcome?.at === repliedAt
  useEffect(() => {
    const el = ref.current
    if (!el || !connected || known || !repliedAt || status !== 'idle') return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect()
        void readOutcome({ id, repliedAt })
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [id, repliedAt, status, known, connected])

  if (needsUser(status)) {
    return <span aria-label={s.waiting} className="shrink-0 rounded-full bg-accent px-2 text-caption leading-5 font-semibold text-accent-fg">{s.yours}</span>
  }
  if (isWorking(status)) {
    return (
      <span role="img" aria-label={s.working} title={s.working} className="flex size-4 shrink-0 items-center justify-center">
        <span className="breathe size-2 rounded-full bg-ink motion-reduce:ring-2 motion-reduce:ring-ink/30" />
      </span>
    )
  }
  const failed = known && outcome.failed
  const reason = m.conversation.timeline.failed
  // A timestamp fallback means this is a sidebar row. Make room for its
  // two 28px actions, keeping any failure visible beside them.
  return (
    <span
      ref={ref}
      className={cn(
        'flex shrink-0 items-center',
        fallback && (failed
          ? 'group-focus-within:mr-15 group-hover:mr-15'
          : 'group-focus-within:invisible group-focus-within:w-14 group-hover:invisible group-hover:w-14'),
      )}
    >
      {failed ? (
        <span role="img" aria-label={reason} title={reason} className="text-danger">
          <CircleAlert size={14} aria-hidden />
        </span>
      ) : unread(thread) ? (
        <span role="img" aria-label={s.unread} title={s.unread} className="mx-1 size-1.5 rounded-full bg-fg" />
      ) : fallback}
    </span>
  )
}
