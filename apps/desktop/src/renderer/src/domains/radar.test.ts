import type { OllupiClient } from '@ollupi/client'
import type { ThreadStartParams, TurnStatus } from '@ollupi/protocol'
import { afterEach, expect, it, vi } from 'vitest'
import { radarAllows, radarFeed, startRadar, useRadar } from './radar'

const notices = vi.hoisted(() => vi.fn())
vi.mock('./notices', () => ({ notify: notices }))

const post = { id: '1934567890123456789', author: 'dev', text: 'A measured speedup', photos: 2 }
const route = { postId: post.id, workspaceId: 'models', reason: 'benchmark' }
const feed = JSON.stringify([post])
const projects = [{ id: 'models', name: 'Models', kind: 'project' as const, archivedAt: null as string | null }]

function fixture() {
  const workspaces = projects.map(p => ({ ...p }))
  const starts: ThreadStartParams[] = []
  const result = { failNext: false, text: JSON.stringify({ routes: [route] }) }
  let changed: ((event: unknown) => void) | undefined
  let close: (() => void) | undefined
  const client = {
    on: (_name: string, cb: typeof changed) => { changed = cb; return () => { changed = undefined } },
    onClose: (cb: () => void) => { close = cb; return () => { close = undefined } },
    call: vi.fn(async (name: string, params: ThreadStartParams) => {
      if (name === 'environment/listFolders') return { path: '/tmp/workspaces', parent: '/tmp', folders: [] }
      if (name === 'environment/makeFolder') return { path: '/tmp/workspaces/Radar' }
      if (name === 'workspace/add') {
        const ws = { id: 'radar-ws', name: 'Radar', kind: 'project' as const, archivedAt: null as string | null }
        workspaces.push(ws)
        return { workspace: ws }
      }
      if (name === 'workspace/rename' || name === 'workspace/updateInstructions') return {}
      if (name === 'thread/start') {
        if (result.failNext) {
          result.failNext = false
          throw new Error('unavailable')
        }
        starts.push(params)
        return { thread: { id: params.firstMessage?.threadId } }
      }
      if (name === 'thread/read') return { items: [
        { type: 'agentMessage', status: 'completed', turnId: 'turn', text: result.text },
        { type: 'agentMessage', status: 'completed', turnId: 'other', text: 'ignore' },
      ] }
    }),
  } as unknown as OllupiClient
  return {
    client, starts, result, workspaces,
    start: () => startRadar(client, 'watch benchmarks', 'local/qwen4', () => workspaces, false),
    close: () => close?.(),
    finish: async (threadId: string, status: TurnStatus = 'completed') => {
      changed?.({ threadId, turn: { id: 'turn', status } })
      await vi.waitFor(() => expect(useRadar.getState().threadId).toBeUndefined())
    },
  }
}

afterEach(() => notices.mockClear())

it('routes only a captured post once to a live project, using original evidence and stable IDs', async () => {
  const keys = []
  for (let i = 0; i < 2; i++) {
    const f = fixture()
    const id = await f.start()
    expect(await f.start()).toBe(id)
    expect(radarAllows(f.client, id, 'click')).toBe(false)
    expect(radarAllows(f.client, id, 'x_feed')).toBe(true)
    expect(radarAllows(f.client, 'regular', 'click')).toBe(true)
    expect(f.starts[0]?.workspaceId).toBe('radar-ws')
    expect(f.starts[0]?.firstMessage?.input).toEqual([{ type: 'text', text: expect.stringContaining('browser_x_feed') }])
    expect(radarFeed(f.client, id, 'turn', feed)).toBe(feed)
    expect(radarFeed(f.client, id, 'turn', feed)).toBe('[]')
    f.result.text = JSON.stringify({ routes: [{ ...route, postId: 'invented' }, { ...route, workspaceId: 'other' }, route, route] })
    await f.finish(id)
    expect(f.starts).toHaveLength(2)
    const target = f.starts[1]!
    expect(target.workspaceId).toBe('models')
    expect(target.firstMessage?.connection).toBe('local/qwen4')
    expect(target.firstMessage?.input).toEqual([{ type: 'text', text: expect.stringContaining('https://x.com/dev/status/' + post.id + '/photo/2') }])
    keys.push(target.firstMessage!.threadId)
    const next = await f.start()
    expect(radarFeed(f.client, next, 'turn', feed)).toBe('[]')
    expect(radarFeed(f.client, 'regular', 'turn', feed)).toBe(feed)
    await f.finish(next)
    expect(f.starts).toHaveLength(3)
  }
  expect(keys[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  expect(keys[0]).toBe(keys[1])
})

it('does not route when a project is archived during review', async () => {
  const f = fixture()
  const id = await f.start()
  radarFeed(f.client, id, 'turn', feed)
  f.workspaces[0]!.archivedAt = 'today'
  await f.finish(id)
  expect(f.starts).toHaveLength(1)
  await expect(f.start()).rejects.toThrow('Add a project')
})

it('ignores other conversations and does not dispatch after a missing feed, interrupted scan or invalid reply', async () => {
  const f = fixture()
  const id = await f.start()
  radarFeed(f.client, 'other', 'turn', feed)
  await f.finish(id)
  expect(notices).toHaveBeenCalledWith(expect.stringContaining('timeline was not read'))
  f.result.text = 'plain prose'
  for (const status of ['completed', 'interrupted', 'failed'] as const) {
    const retry = await f.start()
    expect(radarFeed(f.client, retry, 'turn', feed)).toBe(feed)
    await f.finish(retry, status)
  }
  expect(f.starts).toHaveLength(4)
  await f.start()
  f.close()
  expect(useRadar.getState().threadId).toBeUndefined()
})

it('continues after a failed handoff and retries only the failed post', async () => {
  const f = fixture()
  const id = await f.start()
  const batch = JSON.stringify([post, { ...post, id: '12' }])
  radarFeed(f.client, id, 'turn', batch)
  f.result.text = JSON.stringify({ routes: [route, { ...route, postId: '12' }] })
  f.result.failNext = true
  await f.finish(id)
  expect(f.starts).toHaveLength(2)
  const retry = await f.start()
  expect(radarFeed(f.client, retry, 'turn', batch)).toBe(feed)
  f.close()
})
