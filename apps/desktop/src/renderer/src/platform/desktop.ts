// The only module that touches window.desktop, so the rest of the renderer
// depends on the typed DesktopApi rather than a global.

import type { BackendState, DesktopApi } from '../../../shared/ipc'

declare global {
  interface Window {
    desktop?: DesktopApi
  }
}

/** Dev only: the renderer in a plain browser against an `ollupi serve`
 * started by hand, e.g.
 * http://localhost:5173/?gateway=ws://127.0.0.1:PORT/&token=TOKEN. It has
 * no app browser, so it declares no device and no tools. */
function browserShim(): DesktopApi | undefined {
  if (!import.meta.env.DEV) return undefined
  const q = new URLSearchParams(location.search)
  const url = q.get('gateway')
  const token = q.get('token')
  if (!url || !token) return undefined
  const tokenProfile = token.slice(token.indexOf('.') + 1)
  const state: BackendState = { status: 'ready', url, token, profile: tokenProfile }
  return {
    info: async () => ({ version: 'dev', platform: 'browser', userHome: '' }),
    backend: { state: async () => state, restart: async () => {}, check: async () => {}, onState: () => () => {} },
    servers: { read: async () => ({ active: '', servers: [] }), save: unavailable, select: unavailable, remove: unavailable },
    local: {
      start: unavailable,
      cloudflare: async () => undefined,
      saveCloudflare: unavailable,
      macSandbox: async () => undefined,
      chooseWorkspaceFolder: unavailable,
      chooseMacSandboxRoot: unavailable,
      saveMacSandbox: unavailable,
    },
    // The token is the one the browser was opened with, and names the one
    // profile this tab acts as; nothing can mint another here.
    profile: {
      // The tab already acts as its token's profile; any other needs a token.
      select: async (id: string) => {
        if (id !== tokenProfile) unavailable()
      },
    },
    skills: { import: unavailable },
    browser: {
      state: unavailable,
      place: unavailable,
      open: unavailable,
      newTab: unavailable,
      start: unavailable,
      selectTab: unavailable,
      closeTab: unavailable,
      // This tab has no app browser, so no tabs to close.
      forget: async () => {},
      // No tabs to give: a draft here opens none.
      handOver: async () => {},
      describe: unavailable,
      act: unavailable,
      bookmarks: { list: unavailable, add: unavailable, remove: unavailable },
      // This tab has no app browser, so it has visited nothing.
      history: { count: async () => 0, list: unavailable, remove: unavailable, clear: unavailable },
      suggest: unavailable,
      back: unavailable,
      forward: unavailable,
      reload: unavailable,
      onState: () => () => {},
      onUsed: () => () => {},
      // No page here downloads.
      onDownloaded: () => () => {},
      // No page here asks for anything.
      onPermissionAsked: () => () => {},
      answerPermission: unavailable,
      onPermissionClosed: () => () => {},
    },
    listModels: unavailable,
    balance: async () => undefined,
    // Not the app: nothing to update.
    update: { state: async () => ({ status: 'unsupported' }), check: async () => {}, download: unavailable, restart: unavailable, onState: () => () => {} },
    // A tab of a browser has no Dock and no notifications of its own.
    notify: async () => {},
    onNoticeClicked: () => () => {},
    setBadge: async () => {},
    // A tab in a browser shows a conversation but records no presence: the
    // main process is not there to see the window.
    presence: { context: () => {}, onRows: () => () => {}, ack: () => {} },
    saveFile: unavailable,
    openPath: async () => {},
    revealFile: async () => {},
    contextMenu: async () => undefined,
    // A browser follows its own scheme.
    setColorScheme: async () => {},
    setAppIcon: async () => {},
    radar: { read: async () => ({ focus: '', items: [] }), saveFocus: async () => {}, put: async () => {} },
  }
}

function unavailable(): never {
  throw new Error('window.desktop is unavailable; run the renderer inside the Electron app')
}

export const desktop: DesktopApi = window.desktop ??
  browserShim() ?? {
    info: unavailable,
    backend: { state: unavailable, restart: unavailable, check: unavailable, onState: unavailable },
    servers: { read: unavailable, save: unavailable, select: unavailable, remove: unavailable },
    local: {
      start: unavailable,
      cloudflare: async () => undefined,
      saveCloudflare: unavailable,
      macSandbox: async () => undefined,
      chooseWorkspaceFolder: unavailable,
      chooseMacSandboxRoot: unavailable,
      saveMacSandbox: unavailable,
    },
    skills: { import: unavailable },
    profile: { select: unavailable },
    browser: {
      state: unavailable,
      place: unavailable,
      open: unavailable,
      newTab: unavailable,
      start: unavailable,
      selectTab: unavailable,
      closeTab: unavailable,
      forget: unavailable,
      handOver: unavailable,
      describe: unavailable,
      act: unavailable,
      bookmarks: { list: unavailable, add: unavailable, remove: unavailable },
      history: { count: unavailable, list: unavailable, remove: unavailable, clear: unavailable },
      suggest: unavailable,
      back: unavailable,
      forward: unavailable,
      reload: unavailable,
      onState: () => () => {},
      onUsed: () => () => {},
      onDownloaded: () => () => {},
      onPermissionAsked: () => () => {},
      answerPermission: unavailable,
      onPermissionClosed: () => () => {},
    },
    listModels: unavailable,
    balance: async () => undefined,
    update: { state: unavailable, check: unavailable, download: unavailable, restart: unavailable, onState: () => () => {} },
    notify: unavailable,
    onNoticeClicked: () => () => {},
    setBadge: unavailable,
    presence: { context: unavailable, onRows: () => () => {}, ack: unavailable },
    saveFile: unavailable,
    openPath: unavailable,
    revealFile: unavailable,
    contextMenu: unavailable,
    setColorScheme: unavailable,
    setAppIcon: unavailable,
    radar: { read: async () => ({ focus: '', items: [] }), saveFocus: async () => {}, put: async () => {} },
  }

export async function activeServerIsManaged(): Promise<boolean> {
  const { active, servers } = await desktop.servers.read()
  return servers.some((server) => server.id === active && server.managed)
}
