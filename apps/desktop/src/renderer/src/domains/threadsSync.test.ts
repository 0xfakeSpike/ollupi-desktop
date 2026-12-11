// The thread list is kept across a reconnect, so a row that went away while
// the window was disconnected has no event to say so. The sync reads the
// range the list covered again and drops the rows the pages did not give
// back, while a row announced during that read stays.

import type { OllupiClient } from '@ollupi/client'
import type { ThreadRow, WorkspaceRow } from '@ollupi/protocol'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../platform/desktop', () => ({ desktop: { browser: { forget: vi.fn() } } }))

import { threadsDomain, useThreads } from './threads'
import { useWorkspaces } from './workspaces'

const settings = { permissions: {} }

const workspace = (id: string): WorkspaceRow => ({
  id,
  name: id,
  environmentId: 'e',
  rootPath: '',
  kind: 'scratch',
  providers: {},
  settings,
  createdAt: '',
  updatedAt: '',
})

const thread = (id: string, updatedAt: string): ThreadRow => ({
  id,
  workspaceId: 'w',
  title: id,
  settings,
  status: 'idle',
  createdAt: updatedAt,
  updatedAt,
})

interface Page {
  data: ThreadRow[]
  seq: number
  hasMore: boolean
}

/** A gateway answering thread/list from the pages given, and letting the
 * test announce a change while a read is on its way. */
function gateway(pages: Record<string, Page[]>, duringRead?: () => void) {
  const listeners = new Map<string, ((params: unknown) => void)[]>()
  const asked = new Map<string, number>()
  const client = {
    on(method: string, listener: (params: unknown) => void) {
      listeners.set(method, [...(listeners.get(method) ?? []), listener])
      return () => {}
    },
    call: async (_method: string, params: { workspaceId: string }) => {
      const n = asked.get(params.workspaceId) ?? 0
      asked.set(params.workspaceId, n + 1)
      duringRead?.()
      return pages[params.workspaceId]![Math.min(n, pages[params.workspaceId]!.length - 1)]!
    },
  } as unknown as OllupiClient
  const announce = (params: unknown) => {
    for (const listener of listeners.get('thread/changed') ?? []) listener(params)
  }
  return { client, announce, asked }
}

describe('the thread list after a reconnect', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} })
    vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {}, hidden: true, hasFocus: () => false })
    threadsDomain.disconnect!()
    useWorkspaces.setState({ list: [workspace('w')] })
  })

  it('drops a thread deleted while the window was away', async () => {
    const a = thread('a', '2026-01-02T00:00:00Z')
    const b = thread('b', '2026-01-01T00:00:00Z')
    useThreads.setState({ list: [a, b], more: { w: true } })
    const { client } = gateway({ w: [{ data: [a], seq: 5, hasMore: false }] })

    await threadsDomain.sync!(client)

    expect(useThreads.getState().list.map((t) => t.id)).toEqual(['a'])
    expect(useThreads.getState().more).toEqual({ w: false })
  })

  it('keeps a thread announced while the pages were on their way', async () => {
    const a = thread('a', '2026-01-02T00:00:00Z')
    const b = thread('b', '2026-01-03T00:00:00Z')
    useThreads.setState({ list: [a], more: { w: false } })
    const { client, announce } = gateway({ w: [{ data: [a], seq: 5, hasMore: false }] }, () =>
      announce({ threadId: b.id, thread: b, seq: 6 }),
    )
    threadsDomain.bind!(client)

    await threadsDomain.sync!(client)

    expect(useThreads.getState().list.map((t) => t.id)).toEqual(['b', 'a'])
  })
})
