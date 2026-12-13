// Projects share one workspace across their environment checkouts.
// Every environment also has a scratch workspace. Ollupi sends every change as
// workspace/changed (an "always allow" answer included), before it answers
// the call that made it, so the calls below leave the list to it.

import { compareWorkspaces, hubOf, upsertWorkspace } from '@ollupi/core'
import type { PermissionSettings, WorkspaceChangedNotification, WorkspaceRow } from '@ollupi/protocol'
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { gateway } from '../gateway/connection'
import type { Domain } from '../gateway/domain'
import { run } from '../gateway/run'
import { go, useNavigation } from './navigation'

export const useWorkspaces = create<{ list: WorkspaceRow[] }>()(() => ({ list: [] }))

/** The commit the list holds: a change at or before it is in it already. */
let seen = 0

function changed({ workspace, seq }: WorkspaceChangedNotification): void {
  if (seq <= seen) return
  seen = seq
  useWorkspaces.setState((s) => ({ list: upsertWorkspace(s.list, workspace) }))
}

export const workspacesDomain: Domain = {
  bind: (client) => client.on('workspace/changed', changed),
  sync: async (client) => {
    const { result, newer } = await client.snapshot('workspace/list', {}, ['workspace/changed'])
    seen = result.seq
    useWorkspaces.setState({ list: result.data.slice().sort(compareWorkspaces) })
    newer.forEach((e) => changed(e.params))
  },
  disconnect: () => {
    seen = 0
    useWorkspaces.setState({ list: [] })
  },
}

export function useWorkspace(id: string | undefined): WorkspaceRow | undefined {
  return useWorkspaces((s) => (id ? s.list.find((w) => w.id === id) : undefined))
}

export const isRepositoryWorkspace = (workspace: WorkspaceRow | undefined): boolean =>
  workspace?.kind === 'project' && !!workspace.githubUrl

/** Resolves the checkout used for display and absolute file links. */
export function useCheckoutRoot(workspace: WorkspaceRow | undefined, environmentId: string | undefined, active: boolean, running = false): string {
  const id = workspace?.id
  const savedRoot = !environmentId || workspace?.environmentId === environmentId ? workspace?.rootPath : undefined
  const [resolved, setResolved] = useState<{ id: string; environmentId: string | undefined; root: string }>()
  const cachedRoot = resolved && resolved.id === id && resolved.environmentId === environmentId ? resolved.root : ''
  const root = savedRoot || cachedRoot
  const needsRoot = !root && (isRepositoryWorkspace(workspace) || workspace?.kind === 'scratch')
  // A first agent run can teach the engine a previously unknown runner root.
  useEffect(() => {
    if (!active || !id || !needsRoot) return
    let live = true
    void Promise.resolve().then(() => gateway().call('workspace/resolve', { workspaceId: id, environmentId })).then(({ workspace }) => {
      if (live) setResolved({ id, environmentId, root: workspace.rootPath })
    }).catch(() => undefined)
    return () => { live = false }
  }, [active, id, needsRoot, environmentId, running])
  return root
}

export function activeWorkspaces(list: readonly WorkspaceRow[]): WorkspaceRow[] {
  return list.filter((w) => !w.archivedAt)
}

/** Whether the dialog that adds a workspace is open. */
export const useAddingWorkspace = create<{ open: boolean }>()(() => ({ open: false }))

/** Opens the workspace source picker. */
export function addWorkspace(): void {
  useAddingWorkspace.setState({ open: true })
}

/** Registers the selected source and opens a draft in its workspace. */
export function createWorkspace(source: { githubUrl: string } | { environmentId: string; path: string }): Promise<boolean> {
  return run((e) => e.workspace.add, async () => {
    const { workspace } = await gateway().call('workspace/add', source)
    useAddingWorkspace.setState({ open: false })
    go({ kind: 'draft', workspaceId: workspace.id })
    return true
  }).then(Boolean)
}

export function linkWorkspaceRepository(workspaceId: string, githubUrl: string): Promise<boolean> {
  return run((e) => e.workspace.add, async () => {
    await gateway().call('workspace/linkRepository', { workspaceId, githubUrl })
    return true
  }).then(Boolean)
}

/** The workspaces of one environment are its folders; a deleted one's
 * scratch workspace, the only one it may have had, goes with it. */
export function dropEnvironmentWorkspaces(environmentId: string): void {
  useWorkspaces.setState((s) => ({ list: s.list.filter((w) => w.environmentId !== environmentId) }))
}

export function renameWorkspace(workspaceId: string, name: string): Promise<void | undefined> {
  return run((e) => e.workspace.rename, async () => {
    await gateway().call('workspace/rename', { workspaceId, name })
  })
}

export function setArchived(workspaceId: string, archived: boolean): Promise<void | undefined> {
  return run((e) => (archived ? e.workspace.archive : e.workspace.restore), async () => {
    await gateway().call('workspace/archive', { workspaceId, archived })
  })
}

export function openRadar(): Promise<void | undefined> {
  return run(() => 'Radar', async () => {
    const w = useWorkspaces.getState().list.find(w => w.kind === 'radar' && !w.archivedAt) ?? (await gateway().call('workspace/startRadar', {})).workspace
    go({ kind: 'radar', workspaceId: w.id })
  })
}

/** Opens a draft in the user's hub, creating or restoring the workspace on first use. */
export function openNewDraft(): Promise<void | undefined> {
  return run((e) => e.workspace.superAgent, async () => {
    const screen = useNavigation.getState().screen
    const hub = hubOf(useWorkspaces.getState().list) ?? (await gateway().call('workspace/startHub', {})).workspace
    if (useNavigation.getState().screen === screen) go({ kind: 'draft', workspaceId: hub.id })
  })
}

/** What every conversation in the workspace is told, after its role's own
 * rules; empty clears it. */
export function updateWorkspaceInstructions(workspaceId: string, instructions: string): Promise<boolean> {
  return run((e) => e.workspace.instructions, async () => {
    await gateway().call('workspace/updateInstructions', { workspaceId, instructions })
    return true
  }).then(Boolean)
}

export function updateWorkspacePermissions(workspaceId: string, settings: PermissionSettings): Promise<boolean> {
  return run((e) => e.workspace.permissions, async () => {
    await gateway().call('workspace/updatePermissions', { workspaceId, ...settings })
    return true
  }).then(Boolean)
}
