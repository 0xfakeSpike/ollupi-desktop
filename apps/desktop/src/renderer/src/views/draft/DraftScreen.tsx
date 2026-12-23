// A thread that does not exist yet: pick where it runs and write the first
// message; sending creates it. Its workspace's panels and a browser show
// beside it; the pages it opens become the thread's.

import type { EnvironmentRow } from '@ollupi/protocol'
import { DRAFT_BROWSER } from '../../../../shared/ipc'
import { startThread } from '../../domains/conversation'
import { NEW_CONVERSATION } from '../../domains/drafts'
import { defaultEnvironment, listedEnvironments, useEnvironments, useLocalFolderEnvironmentId } from '../../domains/environments'
import { chooseApproval, chooseEnvironment, go, useNavigation, usePanel } from '../../domains/navigation'
import { openSuperAgent, submitSuperAgentDraft } from '../../domains/superAgent'
import { useUserPolicy } from '../../domains/settings'
import { activeWorkspaces, addWorkspace, isRepositoryWorkspace, useCheckoutRoot, useWorkspace, useWorkspaces } from '../../domains/workspaces'
import { useT } from '../../i18n'
import { workspaceName, workspaceSource } from '../../i18n/format'
import { BrowserPanel } from '../conversation/BrowserPanel'
import { chip, Composer } from '../conversation/Composer'
import { ApprovalPicker } from '../conversation/ApprovalPicker'
import { ModelPicker } from '../conversation/ModelPicker'
import { PanelButtons } from '../conversation/PanelButtons'
import { PanelLeaving } from '../conversation/SidePanel'
import { TodosPanel } from '../conversation/TodosPanel'
import { usePanelTransition } from '../conversation/usePanelTransition'
import { WorkspacePanel } from '../conversation/WorkspacePanels'
import { Suggestions } from './Suggestions'
import { ChevronDown, Folder, Laptop } from 'lucide-react'
import { ToastHost } from '../common/Toasts'

export function DraftScreen({ workspaceId }: { workspaceId: string | undefined }) {
  const named = useWorkspace(workspaceId)
  const localEnvironmentId = useLocalFolderEnvironmentId()
  const panel = usePanel()
  const { shown, leaving } = usePanelTransition(panel)
  const repository = isRepositoryWorkspace(named)
  const localFolder = named?.kind === 'project' && !repository && !!localEnvironmentId && named.environmentId === localEnvironmentId
  const environment = useDraftEnvironment(named?.environmentId, repository)
  // A draft in no project starts in its environment's scratch workspace:
  // its panels are that folder's.
  const scratch = useWorkspaces((s) => s.list.find((w) => w.kind === 'scratch' && w.environmentId === environment?.id))
  const rootPath = useCheckoutRoot(named, environment?.id, panel === 'files' || panel === 'environment')
  const workspace = named ? { ...named, rootPath } : scratch
  const project = workspace && workspace.kind !== 'scratch' ? workspace : undefined
  const approval = useNavigation((s) => s.approval)
  const agentPolicy = useUserPolicy()
  const m = useT()
  // The Super Agent's draft: it hands work to the projects rather than
  // running commands in a folder, so it says that instead.
  const hub = workspace?.kind === 'hub'
  return (
    <div className="@container/screen relative flex h-full">
      {/* The screen's column: a region (@ollupi/ui region.ts) whose menus,
          tooltips and notices stay out of the panels beside it. */}
      <div data-region className="conversation-column @container/column relative flex min-w-0 flex-1 flex-col">
        <header className="drag @container flex h-13.5 shrink-0 items-center justify-end gap-1 border-b border-line pr-4">
          <PanelButtons workspace={!!workspace} hub={hub} thread={undefined} />
        </header>
        <div className="relative min-h-0 flex-1 overflow-y-auto">
          <div className="flex min-h-full flex-col items-center justify-center py-10">
            <h1 className="mb-3 text-center text-display text-fg @xl/column:text-hero">{hub ? m.conversation.draft.hubTitle : m.conversation.draft.title}</h1>
            {hub && <p className="mb-2 max-w-md px-5 text-center text-ui text-fg-muted">{m.conversation.draft.hubIntro}</p>}
            <div className="mb-5 flex max-w-full justify-center px-6">
              <WorkspacePicker workspaceId={project?.id} />
            </div>
            <Composer
              draft={NEW_CONVERSATION}
              placeholder={hub ? m.conversation.draft.hubPlaceholder : m.conversation.draft.placeholder}
              onSubmit={(message) => hub && workspace
                ? submitSuperAgentDraft(workspace.id, message)
                : startThread(workspaceId, message, !named || repository ? environment?.id : undefined)}
              context={localFolder
                ? <span className="flex items-center gap-1.5"><Laptop size={13} />{environment?.name}</span>
                : <EnvironmentPicker current={environment} inWorkspace={!!named && !repository} />}
              toolbar={
                <>
                  <ModelPicker inherited={undefined} />
                  <ApprovalPicker
                    value={approval}
                    inherited={workspace?.settings.approvalPolicy ?? agentPolicy}
                    from={workspace ? m.settings.permissions.fromWorkspace : m.settings.permissions.fromAgent}
                    onChange={chooseApproval}
                  />
                </>
              }
            />
            <Suggestions workspace={project} hub={hub} />
          </div>
          <ToastHost />
        </div>
      </div>
      <PanelLeaving.Provider value={leaving}>
        {shown === 'browser' && <BrowserPanel thread={DRAFT_BROWSER} />}
        {shown && workspace && <WorkspacePanel workspace={workspace} environment={environment} turn={undefined} />}
        {shown === 'todos' && hub && workspace && <TodosPanel />}
      </PanelLeaving.Provider>
    </div>
  )
}

const ADD = '__add__'

/** The project the draft is in, or none: the scratch workspace of the
 * environment chosen. */
function WorkspacePicker({ workspaceId }: { workspaceId: string | undefined }) {
  const workspaces = activeWorkspaces(useWorkspaces((s) => s.list)).filter((w) => w.kind !== 'scratch')
  const current = workspaces.find((w) => w.id === workspaceId)
  const m = useT()
  return (
    <label className={chip} title={current ? m.conversation.draft.commandsRunIn(current.name) : m.conversation.draft.noFolder}>
      <Folder size={15} className="shrink-0" />
      <span className="truncate">{current ? workspaceName(m, current) : m.conversation.draft.noWorkspace}</span>
      {current && <span className="truncate text-fg-subtle">{workspaceSource(m, current)}</span>}
      <ChevronDown size={12} className="shrink-0" />
      <select
        aria-label={m.conversation.draft.workspace}
        className="absolute inset-0 cursor-pointer opacity-0"
        value={workspaceId ?? ''}
        onChange={(e) => {
          const id = e.target.value
          if (id === ADD) addWorkspace()
          else if (workspaces.find((w) => w.id === id)?.kind === 'hub') void openSuperAgent()
          else go({ kind: 'draft', workspaceId: id || undefined })
        }}
      >
        <option value="">{m.conversation.draft.noWorkspace}</option>
        {workspaces.map((w) => (
          <option key={w.id} value={w.id}>
            {[workspaceName(m, w), workspaceSource(m, w)].filter(Boolean).join(' · ')}
          </option>
        ))}
        <option value={ADD}>{m.conversation.draft.addWorkspace}</option>
      </select>
    </label>
  )
}

/** A repository workspace can select any available environment. */
function useDraftEnvironment(workspaceEnvironment: string | undefined, repository: boolean) {
  const list = useEnvironments((s) => s.list)
  const providers = useEnvironments((s) => s.providers)
  const chosen = useNavigation((s) => s.environment)
  const environments = listedEnvironments(list, providers)
  const workspace = list.find((e) => e.id === workspaceEnvironment)
  const selected = environments.find((e) => e.id === chosen)
  if (repository) return selected ?? environments.find((e) => e.id === workspaceEnvironment) ?? defaultEnvironment(environments)
  return workspace ?? selected ?? defaultEnvironment(environments)
}

/** A conversation keeps the environment selected here when it starts. */
function EnvironmentPicker({ current, inWorkspace }: { current: EnvironmentRow | undefined; inWorkspace: boolean }) {
  const list = useEnvironments((s) => s.list)
  const providers = useEnvironments((s) => s.providers)
  const environments = listedEnvironments(list, providers)
  const m = useT()
  const choose = (id: string) => {
    if (id === current?.id) return
    chooseEnvironment(id || undefined)
    if (inWorkspace) go({ kind: 'draft', workspaceId: undefined })
  }
  return (
    <label className={chip}>
      <Laptop size={13} className="shrink-0" />
      <span className="truncate">{current?.name ?? m.conversation.draft.environment}</span>
      <ChevronDown size={12} className="shrink-0" />
      <select
        aria-label={m.conversation.draft.environment}
        className="absolute inset-0 cursor-pointer opacity-0"
        value={current?.id ?? ''}
        onChange={(e) => choose(e.target.value)}
      >
        {environments.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </select>
    </label>
  )
}
