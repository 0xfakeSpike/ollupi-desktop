import type { WorkspaceRow } from '@ollupi/protocol'
import { cn } from '@ollupi/ui'
import { useT } from '../../i18n'
import { workspaceName, workspaceSource } from '../../i18n/format'

export function WorkspaceLabel({ workspace }: { workspace: WorkspaceRow }) {
  const t = useT()
  const source = workspaceSource(t, workspace)
  return (
    <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
      <span className="workspace-name truncate">{workspaceName(t, workspace)}</span>
      {source && (
        <span className={cn('shrink-0 text-small font-medium text-fg-muted', workspace.githubUrl && 'max-w-[48%] truncate')}>
          {source}
        </span>
      )}
    </span>
  )
}
