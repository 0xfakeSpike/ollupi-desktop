// Long-term memory. Extraction runs beside the agent and sends no events,
// so the memory screen reads on demand and keeps its result locally.

import type { MemoryRow, MemoryStatus } from '@ollupi/protocol'
import { gateway } from '../gateway/connection'
import { run } from '../gateway/run'
import type { Messages } from '../i18n'

/** Where a memory applies: to every conversation (global), or to one
 * workspace's, a scratch one's too. */
export type MemoryPlace = { scope: 'global' } | { scope: 'workspace'; workspaceId: string }

/** A place's key in Scopes: the scope, or the workspace id. */
export const placeKey = (p: MemoryPlace): string => (p.scope === 'workspace' ? p.workspaceId : p.scope)

export const placeOf = (row: MemoryRow): MemoryPlace => (row.scope === 'workspace' ? { scope: 'workspace', workspaceId: row.workspaceId! } : { scope: 'global' })

/** Memories by placeKey. */
export type Scopes = Map<string, MemoryRow[]>

/** memory/status counts active memories in every scope, while memory/list
 * reads one, so each is read on its own: global and every workspace,
 * archived ones included, since their memories stay. */
export function readMemory(workspaceIds: string[]): Promise<{ status: MemoryStatus; scopes: Scopes } | undefined> {
  return run((e) => e.memory.load, async () => {
    const client = gateway()
    const places: MemoryPlace[] = [{ scope: 'global' }, ...workspaceIds.map((workspaceId) => ({ scope: 'workspace' as const, workspaceId }))]
    const [status, ...lists] = await Promise.all([client.call('memory/status', {}), ...places.map((p) => client.call('memory/list', p))])
    return { status, scopes: new Map(places.map((p, i) => [placeKey(p), lists[i]!.data])) }
  })
}

/** A kind's display name; a kind this app does not know is shown as sent. */
export function kindLabel(m: Messages, kind: string): string {
  const kinds: Record<string, string | undefined> = m.memory.entry.kinds
  return Object.hasOwn(kinds, kind) ? kinds[kind]! : kind
}

export function editMemory(id: string, text: string): Promise<MemoryRow | undefined> {
  return run((e) => e.memory.save, async () => (await gateway().call('memory/update', { id, text })).memory)
}

/** Takes a local memory to global, or a global one back where it came
 * from, when extraction chose the wrong scope. */
export function moveMemory(id: string): Promise<MemoryRow | undefined> {
  return run((e) => e.memory.move, async () => (await gateway().call('memory/move', { id })).memory)
}

export function forgetMemory(id: string): Promise<boolean> {
  return run((e) => e.memory.forget, async () => {
    await gateway().call('memory/forget', { id })
    return true
  }).then(Boolean)
}

export function reviewMemories(): Promise<boolean> {
  return run((e) => e.memory.review, () => gateway().call('memory/review', {})).then(Boolean)
}

export function readMemoryStatus(): Promise<MemoryStatus | undefined> {
  return run((e) => e.memory.load, () => gateway().call('memory/status', {}))
}
