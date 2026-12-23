// Requests the gateway sends that wait on the user: approvals and
// questions. Each keeps the resolver of its JSON-RPC request, so answering
// is calling it. They belong to the connection that received them; after a
// reconnect the gateway sends every pending one again.

import { waitsForAnswer, waitsForApproval } from '@ollupi/core'
import type { ApprovalRequestParams, Decision, UserInputAnswer, UserInputRequestParams } from '@ollupi/protocol'
import { create } from 'zustand'
import type { Domain } from '../gateway/domain'

export type PendingRequest =
  | { kind: 'approval'; params: ApprovalRequestParams; respond(decision: Decision): void }
  | { kind: 'question'; params: UserInputRequestParams; respond(answers: Record<string, UserInputAnswer>): void; skip(): void }

const useRequests = create<{ byItem: Record<string, PendingRequest> }>()(() => ({ byItem: {} }))

function add(r: PendingRequest): void {
  useRequests.setState((s) => ({ byItem: { ...s.byItem, [r.params.itemId]: r } }))
}

function remove(itemId: string): void {
  useRequests.setState((s) => {
    if (!(itemId in s.byItem)) return s
    const { [itemId]: _, ...rest } = s.byItem
    return { byItem: rest }
  })
}

export const requestsDomain: Domain = {
  bind: (client) => {
    const offs = [
      client.handle(
        'item/toolCall/requestApproval',
        (params) =>
          new Promise((resolve) =>
            add({
              kind: 'approval',
              params,
              respond: (decision) => {
                remove(params.itemId)
                resolve({ decision })
              },
            }),
          ),
      ),
      client.handle(
        'item/tool/requestUserInput',
        (params) =>
          new Promise((resolve) =>
            add({
              kind: 'question',
              params,
              respond: (answers) => {
                remove(params.itemId)
                resolve({ answers })
              },
              // No answers: the call ends declined and the agent goes on without them.
              skip: () => {
                remove(params.itemId)
                resolve({ answers: {}, skipped: true })
              },
            }),
          ),
      ),
      // A request settled elsewhere (another client, or the turn ending)
      // changes its item so that it waits no more.
      client.on('item/changed', ({ item }) => !waitsForApproval(item) && !waitsForAnswer(item) && remove(item.id)),
    ]
    return () => offs.forEach((off) => off())
  },
  // A request belongs to the connection that received it: its resolver
  // dies with it. The gateway sends the pending ones again on the next one.
  closed: () => useRequests.setState({ byItem: {} }),
  disconnect: () => useRequests.setState({ byItem: {} }),
}

/** Calls listener with each request as it arrives. After a reconnect the
 * gateway sends the pending ones again, so a request may arrive twice. */
export function onRequest(listener: (r: PendingRequest) => void): () => void {
  return useRequests.subscribe((now, before) => {
    for (const [id, r] of Object.entries(now.byItem)) if (!(id in before.byItem)) listener(r)
  })
}

export function useHasRequests(): boolean {
  return useRequests((s) => Object.keys(s.byItem).length > 0)
}

export function usePendingRequest(itemId: string): PendingRequest | undefined {
  return useRequests((s) => s.byItem[itemId])
}

/** Requests waiting in one thread, e.g. a subagent's, shown at the
 * parent's call that launched it. */
export function useThreadRequests(threadId: string | undefined): PendingRequest[] {
  const byItem = useRequests((s) => s.byItem)
  return threadId ? Object.values(byItem).filter((r) => r.params.threadId === threadId) : []
}
