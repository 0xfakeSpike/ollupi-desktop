// The contract between the main process and the renderer: channel names and
// the API the preload exposes as window.desktop. Both sides import it, so a
// change is checked on both ends.

import type { AgentRole, PresenceInput } from '@ollupi/protocol'

/** The server the window connects to, as the main process hands it out. */
export type BackendState =
  | { status: 'starting' }
  /** profile is the one the token names, which the window acts as. */
  | { status: 'ready'; url: string; token: string; profile: string }
  /** No server is registered, or none is in use. */
  | { status: 'unset' }
  | { status: 'failed'; failure: BackendFailure }
  | { status: 'stopped' }

/** Why the window cannot connect. The renderer words it in the app's
 * language; a message read off the app's own store is shown as written. */
export type BackendFailure =
  | { kind: 'reported'; message: string | undefined }
  /** A server the window connects to said no: Cloudflare Access refused the
   * service token, the gateway refused the token, or the gateway refused the
   * Host header it was asked with. */
  | { kind: 'remote'; refused: RemoteRefusal; url: string }

export const remoteRefusals = ['access', 'token', 'host'] as const
export type RemoteRefusal = (typeof remoteRefusals)[number]

/** One ollupi server the person registered: `ollupi serve` on this Mac, on
 * another machine, or behind a tunnel. The secrets never come back to the
 * renderer: only whether they are kept. */
export interface ServerSettings {
  id: string
  /** What the list calls it; the address when the person left it empty. */
  name: string
  /** wss://host/, or ws:// on a loopback address (this Mac or an SSH tunnel). */
  url: string
  accessClientId: string
  hasToken: boolean
  hasAccessSecret: boolean
  /** The app runs this server itself: its address and port are its own, and
   * it is started with the app. */
  managed?: boolean
}

/** The servers the app may connect to, and the one it is set to. */
export interface ServersSettings {
  /** The id of the server in use; '' when none is. */
  active: string
  servers: ServerSettings[]
}

/** What the person saves for one server. An empty token or Access secret
 * keeps the one already kept. */
export interface ServerInput {
  /** An id changes that server; none makes one. */
  id?: string
  name: string
  url: string
  token: string
  accessClientId: string
  accessClientSecret: string
}

export interface AppInfo {
  version: string
  platform: string
  /** The user's home folder, which paths shown to them start from as ~. */
  userHome: string
  /** This Mac as the servers know it: the device the app's browser tools
   * run on. The id is kept across starts; the name is the Mac's. None where
   * there is no app browser, as for the renderer in a plain browser. */
  device?: { id: string; name: string }
}

/** The API a provider of the catalog speaks, which picks the backend's
 * client for it, and how this app lists the provider's models. */
export const apiTypes = ['openai', 'anthropic', 'gemini'] as const
export type ApiType = (typeof apiTypes)[number]

/** A profile: a user of ollupi's store, its id the one a token names and
 * its name the one people see it by, empty until someone names it. */
export interface Profile {
  id: string
  name: string
}

/** One model an API lists, with those of its limits the API says. */
export interface ListedModel {
  name: string
  limits?: { context?: number; input?: number; output?: number }
}

/** The models a provider's API lists, or why it could not be asked. */
export type ModelList = { ok: true; models: ListedModel[] } | { ok: false; error: string }

/** A skill folder of this Mac, read for import: its name and every file in
 * it, base64, for the server's skill/parse to read as a skill; or why it
 * cannot be sent. */
export type SkillFolder =
  | { ok: true; folder: string; files: { path: string; data: string; executable?: boolean }[] }
  | { ok: false; error: string }
/** An agent a skill is given to, as the app offers it: the main agent, which
 * ollupi runs as one of two roles by the size of the model (a skill of its
 * is given to both, so a conversation that changes model keeps it), the
 * Super Agent (the hub's role), or one kind of subagent. */
export type SkillAgent = 'main' | 'hub-main-agent' | 'general-sub-agent' | 'explore-sub-agent' | 'verify-sub-agent'
export const skillAgents: readonly SkillAgent[] = ['main', 'hub-main-agent', 'general-sub-agent', 'explore-sub-agent', 'verify-sub-agent']
/** The roles ollupi gives an agent's skill to. */
export function rolesOf(agent: SkillAgent): AgentRole[] {
  return agent === 'main' ? ['full-main-agent', 'compact-main-agent'] : [agent]
}
/** The agents among these roles: the main agent is there when either of
 * its roles is. */
export function agentsOf(roles: readonly string[]): SkillAgent[] {
  return skillAgents.filter((agent) => rolesOf(agent).some((role) => roles.includes(role)))
}


/** One of a thread's browser tabs; id is its page's. */
export interface BrowserTab {
  id: number
  url: string
  title: string
  loading: boolean
}

/** A file a page saved: its name as the page gave it, and where it went;
 * path is undefined when the download did not finish. */
export interface BrowserDownload {
  name: string
  path?: string
}

/** A page asking to use something of the Mac, as the panel shows it. */
export interface BrowserPermission {
  /** Names the question while it is open. */
  id: number
  /** The site asking it, by its host. */
  host: string
  /** Electron's name for what it asks: 'notifications', 'geolocation'… */
  permission: string
  /** Whether the person's answer is kept for the site, or asked again by the
   * next page that wants it. */
  keep: boolean
}

/** A thread's browser tabs as its panel shows them, and the active one's
 * page; an empty page when there is none. */
export interface BrowserState {
  tabs: BrowserTab[]
  active: number | undefined
  url: string
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
}

/** A file a browser tool takes or makes, base64 in data, as the gateway's
 * clientTool calls carry it. */
export interface BrowserFile {
  name: string
  mimeType: string
  data: string
}

/** What a browser action would do, as the server's permission rules see it:
 * the text an approval shows, and the host they match. */
export interface BrowserDescription {
  host: string
  text: string
}

/** How an action ran: the text the agent reads and the files it made, or
 * why it could not be done (refused). */
export type BrowserOutcome = { ok: true; text: string; files?: BrowserFile[] } | { ok: false; refused: string }

/** A provider account's balance, in each currency it holds. */
export interface Balance {
  amounts: { currency: string; amount: number }[]
}

/** A page the person keeps in the browser. */
export interface Bookmark {
  url: string
  title: string
}

/** A Chrome profile's bookmarks, each with the folders it is in. */
export interface ChromeBookmarks {
  profile: string
  bookmarks: (Bookmark & { folder: string })[]
}

export interface BookmarkList {
  own: Bookmark[]
  chrome: ChromeBookmarks[]
}

/** A page the browser opened: how often, and when last. */
export interface Visit {
  url: string
  title: string
  visits: number
  last: number
}

/** What the address bar offers for query: visited and bookmarked pages,
 * best first, and how it completes what is typed, if it does. */
export interface Suggestions {
  query: string
  items: { url: string; title: string; bookmarked: boolean }[]
  /** text completes what is typed, and url is the page it opens. */
  inline?: { text: string; url: string }
}

/** Where the browser panel shows the page, in the window's content. */
export interface BrowserBounds {
  x: number
  y: number
  width: number
  height: number
}

/** The tool provider the app's browser is in the backend, whose tools are
 * browser_<action>; no MCP server can take the name. */
export const BROWSER_PROVIDER = 'browser'

/** Whose tabs a draft's browser panel shows, as a thread's are by its id:
 * the draft's thread takes them when it starts. */
export const DRAFT_BROWSER = 'draft'

/** The app's own updates, from its GitHub releases. unsupported is a build
 * not running from an installed .app (development). A downloaded update is
 * ready: it is installed when the app quits. */
export type UpdateState =
  | { status: 'unsupported' }
  | { status: 'idle' }
  | { status: 'checking' }
  /** current is the running version, which no release is newer than. */
  | { status: 'latest'; current: string }
  | { status: 'available'; version: string }
  | { status: 'downloading'; version: string; received: number; total: number }
  | { status: 'ready'; version: string }
  /** version is the release that failed to download; undefined when the
   * check failed. */
  | { status: 'failed'; version: string | undefined; failure: UpdateFailure }

/** The app's GitHub releases, which it updates from. */
export const RELEASES_URL = 'https://github.com/ollupi/ollupi-desktop/releases'

/** Its release list. A check the person asks for reads this, because
 * /releases/latest never names a prerelease: betas stay out of the automatic
 * checks and appear only when someone looks. */
export const RELEASES_API = 'https://api.github.com/repos/ollupi/ollupi-desktop/releases?per_page=30'

/** Why an update failed. location: the app's folder cannot be written, so
 * the app cannot be replaced where it is (e.g. run from the dmg). */
export type UpdateFailure = { kind: 'location'; path: string } | { kind: 'error'; message: string }

/** Light or dark, or whichever the system uses. */
export type ColorScheme = 'system' | 'light' | 'dark'
export const colorSchemes: readonly ColorScheme[] = ['system', 'light', 'dark']

/** The first theme is the default used on a fresh installation. */
export const appThemes = ['dusk', 'stone', 'blueprint', 'paper', 'evergreen'] as const
export type AppTheme = (typeof appThemes)[number]

/** A system notification about a thread; clicking it opens the thread. */
export interface ThreadNotice {
  threadId: string
  title: string
  body: string
}

/** What the window shows, as the presence recorder needs it: the conversation
 * on screen and the workspace it belongs to. */
export interface PresenceContext {
  threadId: string
  workspaceId: string
}

/** Stretches the main process decided on, handed to a window to write. The
 * window already holds the one gateway connection, and the backend takes a row
 * twice without harm, so every window gets the batch and the first answer is
 * enough. */
export interface PresenceBatch {
  id: string
  rows: PresenceInput[]
}

/** A window's answer to one batch: the rows reached the backend, or it refused
 * them as impossible to store, or the window could not reach it at all. */
export interface PresenceAck {
  batch: string
  outcome: 'wrote' | 'refused' | 'failed'
}

export interface CloudflareSandboxSettings {
  url: string
  hasToken: boolean
  rootPath: string
}

export interface CloudflareSandboxInput {
  url: string
  token: string
  rootPath: string
}

export interface MacSandboxInput {
  url: string
  token?: string
  rootPath: string
}

export interface MacSandboxSettings {
  url: string
  rootPath: string
  defaultRootPath: string
  hasToken: boolean
}

export interface DesktopApi {
  info(): Promise<AppInfo>
  backend: {
    state(): Promise<BackendState>
    /** Reads the server in use again and reconnects to it. */
    restart(): Promise<void>
    /** After a connection to the server fails: asks it why, and turns a
     * refusal into a failed state. */
    check(): Promise<void>
    onState(listener: (state: BackendState) => void): () => void
  }
  /** The ollupi servers this app connects to, as the person registered
   * them. */
  servers: {
    read(): Promise<ServersSettings>
    /** Keeps a server, new or changed. When the one in use is what changed,
     * it reconnects and reloads the window, whose CSP names the new host. */
    save(input: ServerInput): Promise<void>
    /** Makes a server the one to connect to. */
    select(id: string): Promise<void>
    /** Forgets a server; the one in use leaves none in use. */
    remove(id: string): Promise<void>
  }
  /** The ollupi server this app runs itself, on the Mac it is installed on:
   * the same `ollupi serve` anyone can run, started with the app and kept as
   * a server in the list. */
  local: {
    /** Starts it (or starts it again) and makes it the one in use. */
    start(): Promise<void>
    cloudflare(): Promise<CloudflareSandboxSettings | undefined>
    saveCloudflare(input: CloudflareSandboxInput): Promise<void>
    macSandbox(): Promise<MacSandboxSettings | undefined>
    chooseWorkspaceFolder(): Promise<string | null>
    chooseMacSandboxRoot(): Promise<string | null>
    saveMacSandbox(input: MacSandboxInput): Promise<MacSandboxSettings>
  }
  /** Skills are each profile's, in the store, over the gateway; a folder
   * on this Mac is read here for import. */
  skills: {
    /** Asks for a skill folder and reads its files; undefined when none was
     * chosen. */
    import(): Promise<SkillFolder | undefined>
  }
  /** The profile the window acts as. A connection is always one: there is
   * no anonymous one to fall back to. The profiles themselves are ollupi's
   * users, which the operator lists, makes, names and deletes over the
   * gateway. */
  profile: {
    /** Makes a profile the window's on the server in use: its connection
     * reconnects as it, and the next start opens as it. Only an operator's
     * token may act as another profile. */
    select(id: string): Promise<void>
  }
  /** The app's browser: each thread's tabs, which the person and that
   * thread's agent share. The agent acts in the active one; open, back,
   * forward and reload act in it too. */
  browser: {
    state(thread: string): Promise<BrowserState>
    /** Shows the thread's active tab over the panel's area; undefined hides
     * it. */
    place(thread: string, bounds: BrowserBounds | undefined): Promise<void>
    /** Opens what the person typed in the active tab: an address, or a
     * Google search for anything else. */
    open(thread: string, url: string): Promise<void>
    /** Opens the start page in a new tab after the active one, made
     * active. */
    newTab(thread: string): Promise<void>
    /** The browser opened: a thread with no tab yet opens the start page. */
    start(thread: string): Promise<void>
    selectTab(thread: string, id: number): Promise<void>
    closeTab(thread: string, id: number): Promise<void>
    /** Closes the thread's tabs and forgets them: it was archived or
     * deleted, and its pages would only keep the window's memory. */
    forget(thread: string): Promise<void>
    /** Gives a draft's tabs to the thread it started. */
    handOver(from: string, to: string): Promise<void>
    /** What an agent's action would do in the thread's active tab, which
     * the server judges the call by; refused when it cannot be said, as with
     * no page open. */
    describe(thread: string, action: string, args: Record<string, unknown>): Promise<BrowserDescription | { refused: string }>
    /** Does an agent's action in the thread's active tab. match is the host
     * the call was judged by: an action on a tab that has since moved to
     * another site is refused. files are the ones it was given, as an
     * upload's. */
    act(thread: string, action: string, args: Record<string, unknown>, match: string | undefined, files: BrowserFile[]): Promise<BrowserOutcome>
    /** The person's bookmarks, and Chrome's to open; add and remove change
     * the person's and answer with them. */
    bookmarks: {
      list(): Promise<BookmarkList>
      add(url: string, title: string): Promise<Bookmark[]>
      remove(url: string): Promise<Bookmark[]>
    }
    /** The pages the browser has opened, by the person or an agent. */
    history: {
      count(): Promise<number>
      /** The pages matching filter, the most lately opened first. */
      list(filter: string): Promise<Visit[]>
      remove(url: string): Promise<void>
      clear(): Promise<void>
    }
    /** What the address bar offers for what is typed. */
    suggest(query: string): Promise<Suggestions>
    back(thread: string): Promise<void>
    forward(thread: string): Promise<void>
    reload(thread: string): Promise<void>
    onState(listener: (thread: string, state: BrowserState) => void): () => void
    /** The thread's agent acted in its tab. */
    onUsed(listener: (thread: string) => void): () => void
    /** A page's download ended, saved or not. */
    onDownloaded(listener: (thread: string, download: BrowserDownload) => void): () => void
    /** A page asked to use something of the Mac; the person answers it in the
     * panel, and the page waits for that answer. */
    onPermissionAsked(listener: (thread: string, permission: BrowserPermission) => void): () => void
    /** The person's answer to the question that id names. */
    answerPermission(id: number, allow: boolean): Promise<void>
    /** The question that id names was withdrawn unanswered, so the panel takes
     * it away: it waited a minute, or its conversation closed. */
    onPermissionClosed(listener: (thread: string, id: number) => void): () => void
  }
  /** Asks a provider's API which models it serves. The main process asks,
   * as the API would not answer the renderer's origin. An empty base URL is
   * the API's own, as for the backend. */
  listModels(type: ApiType, baseUrl: string, apiKey: string): Promise<ModelList>
  /** What the provider's account has left, when its API tells the key;
   * undefined for any other provider or when the request fails. */
  balance(baseUrl: string, apiKey: string): Promise<Balance | undefined>
  /** The app checks for a newer release itself; downloading one waits for
   * the person to agree. */
  update: {
    state(): Promise<UpdateState>
    check(): Promise<void>
    download(): Promise<void>
    /** Quits, installs the downloaded update and reopens the app. */
    restart(): Promise<void>
    onState(listener: (state: UpdateState) => void): () => void
  }
  /** Shows a system notification, only while no window of the app is in
   * front: the person is looking elsewhere. */
  notify(notice: ThreadNotice): Promise<void>
  /** The person clicked a notification; the window is already in front. */
  onNoticeClicked(listener: (threadId: string) => void): () => void
  /** The Dock's badge: how many threads wait on the person; 0 clears it. */
  setBadge(count: number): Promise<void>
  /** Time the person spent with each conversation, kept in the local backend's
   * database. The main process watches the window and the machine's idle clock
   * itself; the renderer only says which conversation is on screen. */
  presence: {
    /** The conversation the window shows; null when it shows none. */
    context(context: PresenceContext | null): void
    /** Stretches to write through this window's connection; answer with
     * `ack`, and the main process keeps them until someone does. */
    onRows(listener: (batch: PresenceBatch) => void): () => void
    ack(ack: PresenceAck): void
  }
  /** Asks where to save text, suggesting a file name in Documents, and
   * writes it there; undefined when the person cancelled. */
  saveFile(name: string, text: string): Promise<string | undefined>
  openPath(path: string): Promise<void>
  /** Shows a file in Finder, selected. */
  revealFile(path: string): Promise<void>
  /** A native menu at the pointer; resolves to the chosen item's id, or
   * undefined when it closed without a choice. */
  contextMenu(items: ContextMenuItem[]): Promise<string | undefined>
  /** Sets the window's scheme, which the renderer's prefers-color-scheme
   * and the native window chrome both follow. */
  setColorScheme(scheme: ColorScheme): Promise<void>
  /** Shows the theme's icon in the Dock while the app runs. */
  setAppIcon(theme: AppTheme): Promise<void>
  /** Desktop-owned Radar storage: focus instructions and decided X posts. */
  radar: {
    read(): Promise<RadarState>
    saveFocus(focus: string): Promise<void>
    put(item: RadarItem): Promise<void>
  }
}

export interface RadarPost {
  id: string
  author: string
  text: string
  published?: string
  photos?: number
}

export interface RadarTarget {
  workspaceId: string
  threadId: string
  reason: string
}

export interface RadarItem {
  post: RadarPost
  seenAt: number
  reason?: string
  targets?: RadarTarget[]
}

export interface RadarState {
  focus: string
  items: RadarItem[]
}

/** One entry of a context menu, named by the renderer in its language. */
export interface ContextMenuItem {
  id: string
  label: string
}

export const IpcChannel = {
  Info: 'app:info',
  BackendState: 'backend:state',
  BackendRestart: 'backend:restart',
  BackendChanged: 'backend:changed',
  BackendCheck: 'backend:check',
  ServersRead: 'servers:read',
  ServersSave: 'servers:save',
  ServersSelect: 'servers:select',
  ServersRemove: 'servers:remove',
  LocalStart: 'local:start',
  LocalCloudflare: 'local:cloudflare',
  LocalCloudflareSave: 'local:cloudflare:save',
  LocalMacSandbox: 'local:mac-sandbox',
  LocalWorkspaceChooseFolder: 'local:workspace:choose-folder',
  LocalMacSandboxChooseRoot: 'local:mac-sandbox:choose-root',
  LocalMacSandboxSave: 'local:mac-sandbox:save',
  SkillsImport: 'skills:import',
  ProfileSelect: 'profile:select',
  BrowserState: 'browser:state',
  BrowserPlace: 'browser:place',
  BrowserOpen: 'browser:open',
  BrowserNewTab: 'browser:newTab',
  BrowserStart: 'browser:start',
  BrowserSelectTab: 'browser:selectTab',
  BrowserCloseTab: 'browser:closeTab',
  BrowserForget: 'browser:forget',
  BrowserHandOver: 'browser:handOver',
  BrowserDescribe: 'browser:describe',
  BrowserAct: 'browser:act',
  BookmarksList: 'bookmarks:list',
  BookmarksAdd: 'bookmarks:add',
  BookmarksRemove: 'bookmarks:remove',
  HistoryCount: 'history:count',
  HistoryList: 'history:list',
  HistoryRemove: 'history:remove',
  HistoryClear: 'history:clear',
  BrowserSuggest: 'browser:suggest',
  BrowserBack: 'browser:back',
  BrowserForward: 'browser:forward',
  BrowserReload: 'browser:reload',
  BrowserChanged: 'browser:changed',
  BrowserUsed: 'browser:used',
  BrowserDownloaded: 'browser:downloaded',
  BrowserPermissionAsked: 'browser:permissionAsked',
  BrowserPermissionAnswer: 'browser:permissionAnswer',
  BrowserPermissionClosed: 'browser:permissionClosed',
  ListModels: 'models:list',
  Balance: 'models:balance',
  UpdateState: 'update:state',
  UpdateCheck: 'update:check',
  UpdateDownload: 'update:download',
  UpdateRestart: 'update:restart',
  UpdateChanged: 'update:changed',
  Notify: 'app:notify',
  NoticeClicked: 'app:noticeClicked',
  SetBadge: 'app:setBadge',
  PresenceContext: 'presence:context',
  PresenceRows: 'presence:rows',
  PresenceAck: 'presence:ack',
  SaveFile: 'dialog:saveFile',
  OpenPath: 'shell:openPath',
  RevealFile: 'shell:revealFile',
  ContextMenu: 'menu:context',
  SetColorScheme: 'theme:setColorScheme',
  SetAppIcon: 'theme:setAppIcon',
  RadarRead: 'radar:read',
  RadarSaveFocus: 'radar:saveFocus',
  RadarPut: 'radar:put',
} as const

/** Packaged builds serve the renderer from app://ollupi; a server allows
 * that origin with `--allow-origin ollupi`. */
export const APP_SCHEME = 'app'
export const APP_HOST = 'ollupi'

