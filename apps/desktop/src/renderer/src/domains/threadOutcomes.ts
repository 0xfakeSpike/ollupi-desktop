// thread/list reports when a reply ended, but not how. Match that exact
// reply to a live turn or a one-item read. Never retain message contents.
import type { ThreadRow, TurnRow } from '@ollupi/protocol'
import { create } from 'zustand'
import { gateway } from '../gateway/connection'

type Outcome = { at: string; failed: boolean }
export const useOutcomes = create<Record<string, Outcome>>(() => ({}))

export function rememberOutcome(turn: Pick<TurnRow, 'threadId' | 'completedAt' | 'status'>): void {
  const { threadId, completedAt, status } = turn
  if (!completedAt) return
  pending.delete(threadId)
  useOutcomes.setState({ [threadId]: { at: completedAt, failed: status === 'failed' } })
}

// Shared by the sidebar and todos. A different backend/profile must not
// inherit either cached results or reads still in flight.
const pending = new Map<string, { at: string }>()

export function clearOutcomes(): void {
  pending.clear()
  useOutcomes.setState({}, true)
}

export async function readOutcome({ id, repliedAt }: Pick<ThreadRow, 'id' | 'repliedAt'>): Promise<void> {
  if (!repliedAt || pending.get(id)?.at === repliedAt || useOutcomes.getState()[id]?.at === repliedAt) return
  const request = { at: repliedAt }
  pending.set(id, request)
  try {
    const client = gateway()
    const page = await client.call('thread/read', { threadId: id, limit: 1 }, 15_000)
    if (client.isClosed || pending.get(id) !== request || page.thread.repliedAt !== repliedAt) return
    const turn = page.turns.findLast((t) => t.completedAt === repliedAt)
    if (turn) rememberOutcome(turn)
  } catch {
    // This optional check must never replace an unread dot with a network error.
  } finally {
    if (pending.get(id) === request) pending.delete(id)
  }
}
