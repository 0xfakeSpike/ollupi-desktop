// A file belongs to the thread's workspace, possibly on a different
// machine. Keep paths outside it visible without offering a broken link.
import { ArrowUpRight, ChevronDown, FileText } from 'lucide-react'
import { useContext, useState } from 'react'
import { workspacePath } from '../../domains/filePaths'
import { showFile } from '../../domains/navigation'
import { useT } from '../../i18n'
import { ThreadWorkspace } from '../common/FileLink'

const SHOWN = 3

export function ResultFiles({ paths }: { paths: string[] }) {
  const [expanded, setExpanded] = useState(false)
  const m = useT()
  if (!paths.length) return null
  return (
    <div className="flex min-w-0 flex-col divide-y divide-line rounded-xl border border-line">
      {(expanded ? paths : paths.slice(0, SHOWN)).map((path) => <ResultFile key={path} path={path} />)}
      {paths.length > SHOWN && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="flex items-center justify-center gap-1 rounded-b-xl px-4 py-2 text-small text-fg-muted hover:bg-hover hover:text-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
        >
          {expanded ? m.common.showLess : m.conversation.results.more(paths.length - SHOWN)}
          <ChevronDown size={14} aria-hidden className={expanded ? 'rotate-180' : undefined} />
        </button>
      )}
    </div>
  )
}

export function ResultFile({ path }: { path: string }) {
  const workspace = useContext(ThreadWorkspace)
  const inside = workspace && workspacePath(path, workspace.rootPath)
  const shown = inside || path
  const slash = shown.lastIndexOf('/')
  const name = shown.slice(slash + 1)
  return (
    <button
      type="button"
      disabled={!inside}
      title={path}
      onClick={() => workspace && inside && showFile(workspace.id, inside, workspace.environmentId)}
      className="flex w-full min-w-0 items-center gap-2 px-4 py-2.5 text-left text-ui text-fg first:rounded-t-xl last:rounded-b-xl enabled:hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
    >
      <FileText size={15} aria-hidden className="shrink-0 text-fg-muted" />
      <span className="truncate font-medium">{name}</span>
      {slash > 0 && <span className="min-w-0 flex-1 truncate text-small text-fg-subtle">{shown.slice(0, slash)}</span>}
      {inside && <ArrowUpRight size={14} aria-hidden className="ml-auto shrink-0 text-fg-muted" />}
    </button>
  )
}
