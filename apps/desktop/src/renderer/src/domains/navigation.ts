// Client-only UI state: the screen showing, the model chosen for the next
// message, and the panel a conversation shows beside it. Nothing here reaches the server until an action reads it.

import type { ApprovalPolicy } from '@ollupi/protocol'
import { create } from 'zustand'
import { workspaceDraft } from './draftKey'
import { DRAFT_BROWSER } from '../../../shared/ipc'

/** What a conversation shows beside it. */
export type Panel = 'browser' | 'files' | 'terminal' | 'permissions' | 'context' | 'todos'

/** What a conversation has open beside it: its panel, and the file its Files
 * panel shows. Each conversation's own, so another one shows none of it. */
export interface PanelState {
  /** The panel beside it, if one is open. */
  panel?: Panel
  /** The file the Files panel shows, a path relative to its workspace's
   * root; undefined shows the tree. It outlives the panel, so opening the
   * Files panel again finds the file last shown. */
  file?: { workspaceId: string; path: string; environmentId?: string }
}

/** What the agent can do, from where. */
export type CapabilityTab = 'skills' | 'mcp' | 'tools'

/** The profile's own settings, one part at a time: who the window acts as
 * first; then General, with the version and the backend everything runs on.
 * Models, usage and capabilities belong to the platform and are shown only
 * to the operator/admin account inside Settings. */
export const adminSettingsTabs = ['models', 'usage', 'capabilities'] as const
export type AdminSettingsTab = (typeof adminSettingsTabs)[number]

export const personalSettingsTabs = [
  'profiles',
  'general',
  'servers',
  'environments',
  'memory',
  'redaction',
  'notifications',
  'appearance',
  'language',
  'permissions',
] as const

export const settingsTabs = [...personalSettingsTabs, ...adminSettingsTabs] as const
export type SettingsTab = (typeof settingsTabs)[number]

export function isAdminSettingsTab(tab: SettingsTab): tab is AdminSettingsTab {
  return (adminSettingsTabs as readonly string[]).includes(tab)
}

export type Screen =
  | { kind: 'radar' }
  | { kind: 'draft'; workspaceId: string | undefined }
  | { kind: 'thread'; threadId: string }
  | { kind: 'search' }
  /** found: a memory a search led to, with the scope that lists it. */
  | { kind: 'memory'; found?: { id: string; scope: string } }
  /** found: a task a search led to. */
  | { kind: 'cron'; found?: string }
  | { kind: 'capabilities'; tab: CapabilityTab }
  /** The platform's models: the operator sets them, a profile picks among them. */
  | { kind: 'models' }
  /** The tokens the models used. */
  | { kind: 'usage' }
  | { kind: 'settings'; tab: SettingsTab }

type Conversation = Extract<Screen, { kind: 'thread' | 'draft' }>

interface NavigationStore {
  previous: Conversation | undefined
  /** Unsent model overrides, independent of the active conversation. */
  pending: ReadonlyMap<string, string>
  screen: Screen
  /** The environment chosen in the composer, for the conversations started
   * from now on. Undefined starts one in the environment on this machine. */
  environment: string | undefined
  /** The connection chosen in the composer. Undefined sends none, and the
   * server uses the thread's pending choice, last model or account default. */
  model: string | undefined
  /** The approval policy a new conversation starts with, chosen in the
   * draft's composer. Undefined starts it inheriting its workspace's, or
   * the agent's. */
  approval: ApprovalPolicy | undefined
  /** What each conversation has open beside it, by the conversation that
   * opened it: a thread's id, or a draft's place. The conversation on screen
   * shows its own; another one's stays shut until it is back. */
  panels: Record<string, PanelState>
  /** An item to bring into view once its thread shows it, e.g. a message
   * a search found. */
  focus: { threadId: string; itemId: string } | undefined
}

/** Where a reload was, so it comes back there: the conversation that was on
 * screen. sessionStorage keeps it across a reload and loses it with the
 * window, so a fresh launch still starts on a new conversation. */
const OPEN_KEY = 'ollupi.openThread'

export const useNavigation = create<NavigationStore>()(() => ({
  screen: { kind: 'draft', workspaceId: undefined },
  previous: undefined,
  pending: new Map(),
  environment: undefined,
  model: undefined,
  approval: undefined,
  panels: {},
  focus: undefined,
}))

/** Puts back the conversation the window showed before a reload, for the
 * session's first sync to read. Called once when the window loads. */
export function startNavigation(): void {
  const threadId = sessionStorage.getItem(OPEN_KEY)
  if (threadId) useNavigation.setState({ screen: { kind: 'thread', threadId } })
}

/** Shows a screen, and remembers a conversation for a reload. A model choice
 * belongs to the conversation it was made in. */
export function go(screen: Screen): void {
  if (screen.kind === 'thread') sessionStorage.setItem(OPEN_KEY, screen.threadId)
  else sessionStorage.removeItem(OPEN_KEY)
  useNavigation.setState((s) => {
    const last = s.screen.kind === 'thread' || s.screen.kind === 'draft' ? s.screen : s.previous
    const scope = modelScope(screen)
    let pending = s.pending
    // Carry a deliberate model choice into a new workspace, but never
    // overwrite another unsent draft's own selection.
    if (screen.kind === 'draft' && last?.kind === 'draft' && scope && !pending.has(scope)) {
      const choice = pending.get(workspaceDraft(last.workspaceId))
      if (choice) pending = new Map(pending).set(scope, choice)
    }
    // Only the same draft can keep its policy. A different workspace
    // always starts with that workspace's own rules.
    const sameDraft = last?.kind === 'draft' && screen.kind === 'draft' && last.workspaceId === screen.workspaceId
    return {
      screen,
      previous: scope === undefined ? last : undefined,
      panels: panelsOnEntry(s, screen),
      pending,
      model: scope === undefined ? undefined : pending.get(scope),
      approval: sameDraft || scope === undefined ? s.approval : undefined,
    }
  })
}

/** Returning to history must not remount a panel that reads files or starts a shell. */
function panelsOnEntry(s: NavigationStore, screen: Screen): NavigationStore['panels'] {
  if (screen.kind === 'draft') {
    const last = s.screen.kind === 'draft' ? s.screen : s.previous
    if (last?.kind !== 'draft' || last.workspaceId !== screen.workspaceId) {
      const { [DRAFT_BROWSER]: _draft, ...panels } = s.panels
      return panels
    }
  }
  if (screen.kind !== 'thread' || sameThread(s.screen, screen)) return s.panels
  const open = s.panels[screen.threadId]
  if (open?.panel !== 'files' && open?.panel !== 'terminal') return s.panels
  return { ...s.panels, [screen.threadId]: { file: open.file } }
}

/** The conversation a screen keeps its panels by: a thread's id, or the
 * draft's place while its pages are still the draft's. Undefined for a screen
 * with no conversation of its own beside it, which shows no panel. */
function panelScope(screen: Screen): string | undefined {
  return screen.kind === 'thread' ? screen.threadId : screen.kind === 'draft' ? DRAFT_BROWSER : undefined
}

/** Opens a panel beside the conversation on screen, leaving it open when it
 * already is. */
export function openPanel(panel: Panel): void {
  useNavigation.setState((s) => {
    const scope = panelScope(s.screen)
    if (scope === undefined) return s
    const open = s.panels[scope]
    if (open?.panel === panel) return s
    return { panels: { ...s.panels, [scope]: { ...open, panel } } }
  })
}

/** Shows the panel, or closes it when it is the one showing. The file it
 * showed stays, so opening it again finds that file. */
export function togglePanel(panel: Panel): void {
  useNavigation.setState((s) => {
    const scope = panelScope(s.screen)
    if (scope === undefined) return s
    const open = s.panels[scope]
    if (open?.panel !== panel) return { panels: { ...s.panels, [scope]: { ...open, panel } } }
    const closed: PanelState = { ...open }
    delete closed.panel
    const panels = { ...s.panels }
    if (closed.file === undefined) delete panels[scope]
    else panels[scope] = closed
    return { panels }
  })
}

/** The panel to show beside the conversation on screen: the one it opened,
 * never another conversation's. */
export function shownPanel(s: Pick<NavigationStore, 'screen' | 'panels'>): Panel | undefined {
  const scope = panelScope(s.screen)
  return scope === undefined ? undefined : s.panels[scope]?.panel
}

export function usePanel(): Panel | undefined {
  return useNavigation(shownPanel)
}

/** The file the conversation on screen shows in its Files panel, if any. */
export function shownFile(s: Pick<NavigationStore, 'screen' | 'panels'>): PanelState['file'] {
  const scope = panelScope(s.screen)
  return scope === undefined ? undefined : s.panels[scope]?.file
}

export function usePanelFile(): PanelState['file'] {
  return useNavigation(shownFile)
}

/** A draft's open panel goes on beside the thread its pages became. */
export function handOverPanel(from: string, to: string): void {
  useNavigation.setState((s) => {
    const open = s.panels[from]
    if (!open) return s
    const panels = { ...s.panels, [to]: open }
    delete panels[from]
    return { panels }
  })
}

/** A thread that went away leaves no panel behind. */
export function forgetPanel(threadId: string): void {
  const { previous, pending } = useNavigation.getState()
  if (previous?.kind === 'thread' && previous.threadId === threadId) useNavigation.setState({ previous: undefined })
  if (pending.has(threadId)) setPending(threadId, undefined)
  useNavigation.setState((s) => {
    if (s.panels[threadId] === undefined) return s
    const panels = { ...s.panels }
    delete panels[threadId]
    return { panels }
  })
}

/** Shows a workspace's file in the Files panel, opening it; undefined goes
 * back to the tree. */
export function showFile(workspaceId: string, path: string | undefined, environmentId?: string): void {
  useNavigation.setState((s) => {
    const scope = panelScope(s.screen)
    if (scope === undefined) return s
    const open = s.panels[scope]
    return { panels: { ...s.panels, [scope]: { ...open, panel: 'files', file: path === undefined ? undefined : { workspaceId, path, ...(environmentId ? { environmentId } : {}) } } } }
  })
}

export function focusItem(focus: NavigationStore['focus']): void {
  useNavigation.setState({ focus })
}

/** Drops everything that belonged to the profile the window was showing.
 * The next profile starts on a new conversation with no panels, model,
 * environment or approval inherited from the last one. */
export function resetForProfile(): void {
  sessionStorage.removeItem(OPEN_KEY)
  useNavigation.setState((s) => ({
    // Switched from the settings, the window stays there: they are no
    // conversation's, and the profiles listed say which is now in use.
    screen: s.screen.kind === 'settings' ? s.screen : { kind: 'draft', workspaceId: undefined },
    pending: new Map(),
    previous: undefined,
    environment: undefined,
    model: undefined,
    approval: undefined,
    panels: {},
    focus: undefined,
  }))
}

function modelScope(screen: Screen): string | undefined {
  if (screen.kind === 'draft') return workspaceDraft(screen.workspaceId)
  if (screen.kind === 'thread') return screen.threadId
  return undefined
}

export function chooseModel(model: string | undefined): void {
  const scope = modelScope(useNavigation.getState().screen)
  if (scope !== undefined) setPending(scope, model)
}

function setPending(scope: string, choice: string | undefined): void {
  useNavigation.setState((s) => {
    const pending = new Map(s.pending)
    if (choice === undefined) pending.delete(scope)
    else pending.set(scope, choice)
    return { pending, model: modelScope(s.screen) === scope ? choice : s.model }
  })
}

/** A message can finish sending after the user leaves or chooses another model. */
export function modelSent(scope: string, connection: string | undefined): void {
  if (connection && useNavigation.getState().pending.get(scope) === connection) setPending(scope, undefined)
}

export function chooseApproval(approval: ApprovalPolicy | undefined): void {
  useNavigation.setState({ approval })
}

/** Where the conversations started from now on run. A thread keeps the
 * environment it began in, so this is read when one starts, not after. */
export function chooseEnvironment(environment: string | undefined): void {
  useNavigation.setState({ environment, approval: undefined })
}

function sameThread(a: Screen, b: Screen): boolean {
  return a.kind === 'thread' && b.kind === 'thread' && a.threadId === b.threadId
}

export function useOpenThreadId(): string | undefined {
  return useNavigation((s) => (s.screen.kind === 'thread' ? s.screen.threadId : undefined))
}

export function openThreadId(): string | undefined {
  const s = useNavigation.getState().screen
  return s.kind === 'thread' ? s.threadId : undefined
}

/** A thread's agent acted in its browser tab: that conversation, if it is
 * on screen, shows it, so the person sees what it does. */
export function showBrowser(thread: string): void {
  useNavigation.setState((s) => (s.screen.kind === 'thread' && s.screen.threadId === thread ? { panels: { ...s.panels, [thread]: { ...s.panels[thread], panel: 'browser' } } } : s))
}
