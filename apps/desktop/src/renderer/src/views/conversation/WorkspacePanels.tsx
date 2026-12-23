// Files and the terminal follow the selected checkout, both in drafts and
// in existing conversations.

import type { EnvironmentRow, WorkspaceRow } from '@ollupi/protocol'
import { usePanel } from '../../domains/navigation'
import { FilesPanel } from './FilesPanel'
import { TerminalPanel } from './TerminalPanel'

/** The workspace panel showing, if one is. */
export function WorkspacePanel({
  workspace,
  environment,
}: {
  workspace: WorkspaceRow
  environment: EnvironmentRow | undefined
}) {
  const panel = usePanel()
  const environmentId = environment?.id ?? workspace.environmentId
  const key = `${workspace.id}:${environmentId ?? ''}`
  const checkout = { ...workspace, environmentId }
  if (panel === 'files') return <FilesPanel key={key} workspace={checkout} />
  if (panel === 'terminal') return <TerminalPanel key={key} workspace={checkout} />
  return null
}
