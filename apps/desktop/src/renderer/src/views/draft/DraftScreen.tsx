// A thread that does not exist yet: pick where it runs and write the first
// message; sending creates it. Its workspace's panels and a browser show
// beside it; the pages it opens become the thread's.

import { ChevronDown } from 'lucide-react'
import type { EnvironmentRow } from '@ollupi/protocol'
import { DRAFT_BROWSER } from '../../../../shared/ipc'
import { startThread } from '../../domains/conversation'
import { workspaceDraft } from '../../domains/drafts'
import { defaultEnvironment, listedEnvironments, useEnvironments, useLocalFolderEnvironmentId } from '../../domains/environments'
import { chooseApproval, chooseEnvironment, go, useNavigation, usePanel } from '../../domains/navigation'
import { openSuperAgent, submitSuperAgentDraft } from '../../domains/superAgent'
import { useUserPolicy } from '../../domains/settings'
import { activeWorkspaces, addWorkspace, isRepositoryWorkspace, useCheckoutRoot, useWorkspace, useWorkspaces } from '../../domains/workspaces'
import { useT } from '../../i18n'
import { workspaceCaption } from '../../i18n/format'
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
import { Emblem, Horizon } from '../common/wolf/Wolf'
import { useThreads } from '../../domains/threads'
import { ToastHost } from '../common/Toasts'

export function DraftScreen({ workspaceId }: { workspaceId: string | undefined }) {
  const draft = workspaceDraft(workspaceId)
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
  const rootPath = useCheckoutRoot(named, environment?.id, panel === 'files')
  const workspace = named ? { ...named, rootPath } : scratch
  const project = workspace && workspace.kind !== 'scratch' ? workspace : undefined
  const approval = useNavigation((s) => s.approval)
  const agentPolicy = useUserPolicy()
  const m = useT()
  // Known once the thread list has been read (more has a key per scope).
  const firstUse = useThreads((s) => Object.keys(s.more).length > 0 && s.list.length === 0)
  // The Super Agent's draft: it hands work to the projects rather than
  // running commands in a folder, so it says that instead.
  const hub = workspace?.kind === 'hub'
  return (
    <div className="@container/screen relative flex h-full">
      {/* The screen's column: a region (@ollupi/ui region.ts) whose menus,
          tooltips and notices stay out of the panels beside it. */}
      <div data-region className="@container/draft relative flex min-w-0 flex-1 flex-col">
        <header className="drag @container flex h-16 shrink-0 items-center justify-end gap-2 px-5">
          <PanelButtons workspace={!!workspace} hub={hub} thread={undefined} />
        </header>
        {/* The greeting and the cards share the message box's column: the
            page reads as one axis, not a title in the middle of a sheet. */}
        <div className="relative min-h-0 flex-1">
          <div className="h-full overflow-y-auto px-6">
            <div className="mx-auto flex min-h-full w-full max-w-thread flex-col items-center justify-center gap-2 pb-24 [@media(max-height:740px)]:pb-5">
              {/* Before the first conversation ever, the little wolf says hello once. */}
              {/* The emblem the first time; under dusk, a small savanna horizon after. */}
              {firstUse ? <Emblem className="mb-3 size-16" /> : <Horizon className="pointer-events-none mb-4 h-auto w-80 max-w-full [@media(max-height:660px)]:hidden" />}
              <h1 className="text-center text-hero text-fg">{hub ? m.conversation.draft.hubTitle : m.conversation.draft.title}</h1>
              {(hub || !project) && (
                <p className="max-w-full text-center text-ui text-fg-muted">
                  {hub ? m.conversation.draft.hubIntro : m.conversation.draft.noFolder}
                </p>
              )}
              <Suggestions draftKey={draft} workspace={project} hub={hub} />
            </div>
          </div>
          {/* Above the message box, so the box cannot paint over it. */}
          <ToastHost />
        </div>
        <Composer
          key={draft}
          draft={draft}
          placeholder={hub ? m.conversation.draft.hubPlaceholder : m.conversation.draft.placeholder}
          onSubmit={(message) => hub && workspace
            ? submitSuperAgentDraft(workspace.id, message)
            : startThread(workspaceId, message, !named || repository ? environment?.id : undefined)}
          toolbar={
            <>
              <div className="flex max-w-full min-w-0 items-center gap-2">
                {localFolder
                  ? <span className={locationLabel} title={environment?.name}>{m.settings.servers.thisMac}</span>
                  : <EnvironmentPicker current={environment} inWorkspace={!!named && !repository} />}
                <WorkspacePicker workspaceId={project?.id} />
              </div>
              <div className="flex max-w-full min-w-0 items-center gap-2">
                <ModelPicker inherited={undefined} />
                <ApprovalPicker
                  value={approval}
                  inherited={workspace?.settings.approvalPolicy ?? agentPolicy}
                  from={m.settings.permissions.fromWorkspace}
                  onChange={chooseApproval}
                />
              </div>
            </>
          }
        />
      </div>
      <PanelLeaving.Provider value={leaving}>
        {shown === 'browser' && <BrowserPanel thread={DRAFT_BROWSER} />}
        {shown && workspace && <WorkspacePanel workspace={workspace} environment={environment} />}
        {shown === 'todos' && hub && workspace && <TodosPanel />}
      </PanelLeaving.Provider>
    </div>
  )
}

const ADD = '__add__'
const locationLabel = 'max-w-40 truncate px-1 text-small text-fg-muted'

/** The project the draft is in, or none: the scratch workspace of the
 * environment chosen. */
function WorkspacePicker({ workspaceId }: { workspaceId: string | undefined }) {
  const workspaces = activeWorkspaces(useWorkspaces((s) => s.list)).filter((w) => w.kind !== 'scratch')
  const current = workspaces.find((w) => w.id === workspaceId)
  const m = useT()
  return (
    <label className={chip}>
      <span className="truncate">{current ? workspaceCaption(m, current) : m.conversation.draft.noWorkspace}</span>
      <ChevronDown size={12} aria-hidden className="ml-1 shrink-0 opacity-60" />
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
            {workspaceCaption(m, w)}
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
  if (current && environments.length === 1 && environments[0]?.id === current.id) {
    return <span className={locationLabel} title={current.name}>{current.name}</span>
  }
  const choose = (id: string) => {
    if (id === current?.id) return
    chooseEnvironment(id || undefined)
    if (inWorkspace) go({ kind: 'draft', workspaceId: undefined })
  }
  return (
    <label className={chip}>
      <span className="truncate">{current?.name ?? m.conversation.draft.environment}</span>
      <ChevronDown size={12} aria-hidden className="ml-1 shrink-0 opacity-60" />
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
