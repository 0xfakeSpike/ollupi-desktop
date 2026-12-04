import type { WorkspaceRow } from '@ollupi/protocol'
import { beforeEach, expect, it, vi } from 'vitest'
import { go, useNavigation } from './navigation'
import { openNewDraft, useWorkspaces } from './workspaces'

const call = vi.hoisted(() => vi.fn())
vi.mock('../gateway/connection', () => ({ gateway: () => ({ call }) }))
vi.mock('../platform/desktop', () => ({ desktop: {} }))
vi.stubGlobal('sessionStorage', { removeItem: vi.fn(), setItem: vi.fn() })

const hub: WorkspaceRow = {
  id: 'super', name: 'Super Agent', kind: 'hub', environmentId: 'mac', rootPath: '',
  providers: {}, settings: { permissions: {} }, createdAt: '', updatedAt: '',
}

beforeEach(() => {
  call.mockReset()
  useWorkspaces.setState({ list: [] })
  go({ kind: 'draft', workspaceId: 'previous-project' })
})

it('opens a global draft in the active hub even when the gateway is offline', async () => {
  useWorkspaces.setState({ list: [hub] })
  await openNewDraft()
  expect(useNavigation.getState().screen).toEqual({ kind: 'draft', workspaceId: hub.id })
  expect(call).not.toHaveBeenCalled()
})

it.each([{ list: [] }, { list: [{ ...hub, archivedAt: 'yesterday' }] }])('creates or restores the hub before opening the draft', async ({ list }) => {
  useWorkspaces.setState({ list })
  call.mockResolvedValue({ workspace: hub })
  await openNewDraft()
  expect(call).toHaveBeenCalledWith('workspace/startHub', {})
  expect(useNavigation.getState().screen).toEqual({ kind: 'draft', workspaceId: hub.id })
})

it('respects a later navigation while the hub is being created', async () => {
  call.mockResolvedValue({ workspace: hub })
  const opening = openNewDraft()
  go({ kind: 'thread', threadId: 'selected' })
  await opening
  expect(useNavigation.getState().screen).toEqual({ kind: 'thread', threadId: 'selected' })
})

it('keeps the current screen when the gateway cannot open the hub', async () => {
  call.mockRejectedValue(new Error('runner unavailable'))
  await openNewDraft()
  expect(useNavigation.getState().screen).toEqual({ kind: 'draft', workspaceId: 'previous-project' })
})
