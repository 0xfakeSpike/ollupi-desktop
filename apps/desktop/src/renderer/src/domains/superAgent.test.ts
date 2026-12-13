import type { ThreadRow, WorkspaceRow } from '@ollupi/protocol'
import { beforeEach, expect, it, vi } from 'vitest'
import { go, useNavigation } from './navigation'
import { sendMessage, startThread } from './conversation'
import { openSuperAgent, submitSuperAgentDraft } from './superAgent'
import { useThreads } from './threads'
import { useWorkspaces } from './workspaces'

vi.mock('./conversation', () => ({
  openThread: (threadId: string) => go({ kind: 'thread', threadId }),
  sendMessage: vi.fn(),
  startThread: vi.fn(),
}))

const call = vi.hoisted(() => vi.fn())
vi.mock('../gateway/connection', () => ({ gateway: () => ({ call }) }))
vi.mock('../platform/desktop', () => ({ desktop: {} }))
vi.stubGlobal('sessionStorage', { removeItem: vi.fn(), setItem: vi.fn() })

const hub: WorkspaceRow = {
  id: 'super', name: 'Super Agent', kind: 'hub', environmentId: 'mac', rootPath: '',
  providers: {}, settings: { permissions: {} }, createdAt: '', updatedAt: '',
}

const thread: ThreadRow = {
  id: 'recent', workspaceId: hub.id, title: 'Plan', status: 'idle',
  settings: { permissions: {} }, createdAt: '', updatedAt: '',
}

beforeEach(() => {
  vi.resetAllMocks()
  useThreads.setState({ list: [], loading: {}, syncing: false })
  useWorkspaces.setState({ list: [] })
  go({ kind: 'draft', workspaceId: 'previous-project' })
})

it('opens a first draft in an empty active hub even when offline', async () => {
  useWorkspaces.setState({ list: [hub] })
  await openSuperAgent()
  expect(useNavigation.getState().screen).toEqual({ kind: 'draft', workspaceId: hub.id })
  expect(call).not.toHaveBeenCalled()
})

it.each([{ list: [] }, { list: [{ ...hub, archivedAt: 'yesterday' }] }])('creates or restores the hub before opening the draft', async ({ list }) => {
  useWorkspaces.setState({ list })
  call.mockResolvedValueOnce({ workspace: hub }).mockResolvedValueOnce({ data: [] })
  await openSuperAgent()
  expect(call).toHaveBeenCalledWith('workspace/startHub', {})
  expect(useNavigation.getState().screen).toEqual({ kind: 'draft', workspaceId: hub.id })
})

it('respects a later navigation while the hub is being created', async () => {
  call.mockResolvedValueOnce({ workspace: hub })
  const opening = openSuperAgent()
  go({ kind: 'thread', threadId: 'selected' })
  await opening
  expect(useNavigation.getState().screen).toEqual({ kind: 'thread', threadId: 'selected' })
})

it('keeps the current screen when the gateway cannot open the hub', async () => {
  call.mockRejectedValue(new Error('runner unavailable'))
  await openSuperAgent()
  expect(useNavigation.getState().screen).toEqual({ kind: 'draft', workspaceId: 'previous-project' })
})

it('resumes the most recent top-level hub conversation, including when busy', async () => {
  useWorkspaces.setState({ list: [hub] })
  useThreads.setState({ list: [
    { ...thread, id: 'legacy', hubHistory: true },
    { ...thread, id: 'project', workspaceId: 'other' },
    { ...thread, id: 'archived', archivedAt: 'yesterday' },
    { ...thread, id: 'child', parentThreadId: 'recent' },
    { ...thread, status: 'active' },
    { ...thread, id: 'older' },
  ] })
  await openSuperAgent()
  expect(useNavigation.getState().screen).toEqual({ kind: 'thread', threadId: thread.id })
  await openSuperAgent()
  expect(useNavigation.getState().screen).toEqual({ kind: 'thread', threadId: thread.id })
  expect(call).not.toHaveBeenCalled()
})

it('checks for an existing conversation before showing a restored hub draft', async () => {
  useWorkspaces.setState({ list: [{ ...hub, archivedAt: 'yesterday' }] })
  call.mockResolvedValueOnce({ workspace: hub }).mockResolvedValueOnce({ data: [thread] })
  await openSuperAgent()
  expect(call).toHaveBeenCalledWith('thread/list', { workspaceId: hub.id, limit: 1 })
  expect(useNavigation.getState().screen).toEqual({ kind: 'thread', threadId: thread.id })
})

it('does not take over after navigating away during a thread lookup', async () => {
  useWorkspaces.setState({ list: [hub] })
  useThreads.setState({ loading: { [hub.id]: true } })
  call.mockResolvedValueOnce({ data: [thread] })
  const opening = openSuperAgent()
  go({ kind: 'search' })
  await opening
  expect(useNavigation.getState().screen).toEqual({ kind: 'search' })
})

it('starts only the first conversation and rechecks the list before submitting a stale draft', async () => {
  const message = { text: 'plan', files: [] }
  vi.mocked(startThread).mockResolvedValue(true)
  vi.mocked(sendMessage).mockResolvedValue(true)
  go({ kind: 'draft', workspaceId: hub.id })
  expect(await submitSuperAgentDraft(hub.id, message)).toBe(true)
  expect(startThread).toHaveBeenCalledWith(hub.id, message)

  useThreads.setState({ list: [thread] })
  expect(await submitSuperAgentDraft(hub.id, message)).toBe(true)
  expect(startThread).toHaveBeenCalledTimes(1)
  expect(sendMessage).toHaveBeenCalledWith(thread.id, message, 'queue')
  expect(useNavigation.getState().screen).toEqual({ kind: 'thread', threadId: thread.id })
})

it('keeps the draft when a follow-up fails instead of starting another thread', async () => {
  go({ kind: 'draft', workspaceId: hub.id })
  useThreads.setState({ list: [thread] })
  vi.mocked(sendMessage).mockResolvedValue(false)
  expect(await submitSuperAgentDraft(hub.id, { text: 'next', files: [] })).toBe(false)
  expect(startThread).not.toHaveBeenCalled()
  expect(useNavigation.getState().screen).toEqual({ kind: 'draft', workspaceId: hub.id })
})
