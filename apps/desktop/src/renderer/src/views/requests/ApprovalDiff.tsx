import { createsFile } from '@ollupi/core'
import type { FileChange } from '@ollupi/protocol'
import { cn } from '@ollupi/ui'
import { ArrowUpRight, FileText } from 'lucide-react'
import { useState } from 'react'
import { workspacePath } from '../../domains/filePaths'
import { useT } from '../../i18n'
import { useOpenFile } from '../common/FileLink'
import { CopyButton } from '../common/Markdown'
import { useTimelineMessages } from '../conversation/timelineMessages'

const PREVIEW = 12

/** Render only the frozen change from the request. An existing file opens
 * for context, but a later workspace read must never replace this diff. */
export function ApprovalDiff({ change, itemId }: { change: FileChange; itemId: string }) {
  const words = useTimelineMessages()
  const m = useT()
  const [expanded, setExpanded] = useState(false)
  const opener = useOpenFile()
  const path = opener && !createsFile(change) && workspacePath(change.path, opener.rootPath)
  const lines = change.diff.split('\n')
  if (!lines.at(-1)) lines.pop()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center gap-2 text-ui font-medium">
        <FileText size={15} aria-hidden className="shrink-0 text-fg-muted" />
        {opener && path ? (
          <button
            type="button"
            onClick={(event) => opener.open(path, event, itemId)}
            className="flex min-w-0 items-center gap-1 rounded-sm text-left hover:underline focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
          >
            <span className="break-all">{change.path}</span>
            <ArrowUpRight size={14} aria-hidden className="shrink-0 text-fg-muted" />
          </button>
        ) : <span className="selectable break-all">{change.path}</span>}
        <span className="ml-auto flex shrink-0 items-center gap-1 font-mono text-small tabular-nums">
          {change.added > 0 && <span className="text-success">+{change.added}</span>}
          {change.removed > 0 && <span className="text-danger">−{change.removed}</span>}
          {change.diff && <CopyButton text={change.diff} />}
        </span>
      </div>
      {lines.length > 0 && (
        <pre className="selectable overflow-x-auto font-mono text-ui whitespace-pre-wrap [overflow-wrap:anywhere]">
          {lines.slice(0, expanded ? undefined : PREVIEW).map((line, i) => {
            const header = line.startsWith('@@') || (i < 2 && /^(---|\+\+\+) /.test(line))
            const removed = !header && line.startsWith('-')
            const added = !header && line.startsWith('+')
            return (
              <span key={i} className={cn('block min-h-5', header && 'text-fg-subtle', added && 'font-semibold text-success', removed && 'text-fg-muted')}>
                {removed ? <>-<span className="line-through">{line.slice(1)}</span></> : line}
              </span>
            )
          })}
        </pre>
      )}
      {lines.length > PREVIEW && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="self-start rounded-sm text-small text-fg-muted hover:text-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
        >
          {expanded ? m.common.showLess : words.expandDiff(lines.length - PREVIEW)}
        </button>
      )}
    </div>
  )
}
