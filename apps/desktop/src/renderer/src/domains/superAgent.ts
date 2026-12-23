import { hubOf } from '@ollupi/core'
import type { ThreadRow } from '@ollupi/protocol'
import { gateway } from '../gateway/connection'
import { run } from '../gateway/run'
import { openThread, sendMessage, startThread, type Message } from './conversation'
import { focusDraft, workspaceDraft } from './drafts'
import { go, modelSent, useNavigation } from './navigation'
import { useThreads } from './threads'
import { useWorkspaces } from './workspaces'

/** thread/list is newest first. Older hub conversations remain searchable. */
export function superAgentThread(list: readonly ThreadRow[], workspaceId: string): ThreadRow | undefined {
  return list.find((t) => t.workspaceId === workspaceId && !t.hubHistory && !t.archivedAt && !t.parentThreadId)
}

export function openSuperAgent(): Promise<void | undefined> {
  return run((e) => e.workspace.superAgent, async () => {
    const { screen } = useNavigation.getState()
    const active = hubOf(useWorkspaces.getState().list)
    const hub = active ?? (await gateway().call('workspace/startHub', {})).workspace
    if (useNavigation.getState().screen !== screen) return

    // A restored workspace may still be waiting for its first sidebar page.
    const { list, loading, syncing } = useThreads.getState()
    let thread = superAgentThread(list, hub.id)
    if (!active || loading[hub.id] || syncing) {
      const page = await gateway().call('thread/list', { workspaceId: hub.id, limit: 1 })
      if (useNavigation.getState().screen !== screen) return
      thread = superAgentThread(page.data, hub.id)
    }
    if (thread) {
      if (screen.kind === 'thread' && screen.threadId === thread.id) focusDraft(thread.id)
      else await openThread(thread.id)
    } else {
      go({ kind: 'draft', workspaceId: hub.id })
      focusDraft(workspaceDraft(hub.id))
    }
  })
}

/** A different device may have started the conversation while the draft was open. */
export async function submitSuperAgentDraft(workspaceId: string, message: Message): Promise<boolean> {
  const thread = superAgentThread(useThreads.getState().list, workspaceId)
  if (!thread) return startThread(workspaceId, message)
  const { screen, model } = useNavigation.getState()
  const sent = await sendMessage(thread.id, message, 'queue')
  if (sent) modelSent(workspaceDraft(workspaceId), model)
  if (sent && useNavigation.getState().screen === screen) void openThread(thread.id)
  return sent
}
