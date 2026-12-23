import type { WorkspaceRow } from '@ollupi/protocol'
import { cn } from '@ollupi/ui'
import { useT } from '../../i18n'
import { workspaceName, workspaceSource } from '../../i18n/format'

export function WorkspaceLabel({ workspace, stacked }: { workspace: WorkspaceRow; stacked?: boolean }) {
  const t = useT()
  const source = workspaceSource(t, workspace)
  return (
    <span className={cn('flex min-w-0', stacked ? 'flex-col' : 'items-baseline gap-1.5')}>
      <span className="workspace-name truncate">{workspaceName(t, workspace)}</span>
      {source && (
        <span className={cn('font-medium text-fg-muted', stacked ? 'truncate text-caption' : workspace.githubUrl ? 'max-w-28 truncate text-small' : 'shrink-0 text-small')}>
          {source}
        </span>
      )}
    </span>
  )
}
