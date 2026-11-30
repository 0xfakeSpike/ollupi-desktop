// The panels a workspace gives a conversation, its files, its environment
// with the changes in it, and its terminal: beside a thread, and beside a
// draft once it has a workspace, as they need its folder and not the thread.

import type { EnvironmentRow, WorkspaceRow } from '@ollupi/protocol'
import { usePanel } from '../../domains/navigation'
import { EnvironmentPanel } from './EnvironmentPanel'
import { FilesPanel } from './FilesPanel'
import { TerminalPanel } from './TerminalPanel'

/** The workspace panel showing, if one is. */
export function WorkspacePanel({
  workspace,
  environment,
  turn,
}: {
  workspace: WorkspaceRow
  environment: EnvironmentRow | undefined
  /** The running turn, if any. */
  turn: string | undefined
}) {
  const panel = usePanel()
  const environmentId = environment?.id ?? workspace.environmentId
  const key = `${workspace.id}:${environmentId ?? ''}`
  const checkout = { ...workspace, environmentId }
  if (panel === 'files') return <FilesPanel key={key} workspace={checkout} />
  if (panel === 'environment') return <EnvironmentPanel key={key} workspace={checkout} environment={environment} turn={turn} />
  if (panel === 'terminal') return <TerminalPanel key={key} workspace={checkout} />
  return null
}
