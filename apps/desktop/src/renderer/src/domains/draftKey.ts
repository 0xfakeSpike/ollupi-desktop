/** The new-conversation page's box, which no thread owns yet. */
export const NEW_CONVERSATION = 'new-conversation'

export function workspaceDraft(workspaceId: string | undefined): string {
  return workspaceId ? `new-conversation:${workspaceId}` : NEW_CONVERSATION
}
