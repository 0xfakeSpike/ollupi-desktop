// The main-process side of DesktopApi: the native capabilities the renderer
// may use. Handlers validate their input; the renderer gets no general shell
// access.

import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, net, shell, type WebContents } from 'electron'
import { writeFile } from 'node:fs/promises'
import { basename, isAbsolute, join } from 'node:path'
import { errorMessage } from '@ollupi/client'
import { apiTypes, appThemes, colorSchemes, IpcChannel, type ApiType, type AppTheme, type AppInfo, type BackendState, type BrowserBounds, type BrowserDownload, type BrowserFile, type BrowserOutcome, type BrowserPermission, type BrowserState, type ColorScheme, type ContextMenuItem, type PresenceAck, type PresenceContext, type ServerInput, type ThreadNotice, type UpdateState } from '../shared/ipc'
import type { Db } from './db'
import { setAppIcon } from './appIcon'
import { showBreakoutOverlay } from './window'
import type { Backend } from './backend/backend'
import type { LocalCloudflareStore } from './backend/cloudflare'
import type { ServerStore, ServerTarget } from './backend/servers'
import { readSkillFolder } from './backend/skills'
import type { LocalServer } from './localServer'
import { START_PAGE, typedPage } from './browser/address'
import type { Bookmarks } from './browser/bookmarks'
import { Refusal, type AgentBrowser } from './browser/browser'
import type { History } from './browser/history'
import { suggest } from './browser/suggest'
import { providerBalance } from './balance'
import { listModels } from './models'
import { setBadge, showNotice } from './notices'
import type { Presence } from './presence/presence'
import type { AppUpdater } from './update'

export function registerIpc(
  backend: Backend,
  servers: ServerStore,
  local: LocalServer,
  browser: AgentBrowser,
  bookmarks: Bookmarks,
  history: History,
  updater: AppUpdater,
  presence: Presence,
  device: NonNullable<AppInfo['device']>,
  cloudflare: LocalCloudflareStore,
  db: Db,
): void {
  const info: AppInfo = { version: app.getVersion(), platform: process.platform, userHome: app.getPath('home'), device }
  ipcMain.handle(IpcChannel.Info, () => info)
  ipcMain.handle(IpcChannel.BackendState, () => backend.state)
  ipcMain.handle(IpcChannel.BackendRestart, () => backend.restart())
  ipcMain.handle(IpcChannel.BackendCheck, () => backend.check())
  ipcMain.handle(IpcChannel.ServersRead, () => servers.read())
  // A new server, an edit, a switch or a removal that changes what the
  // window connects to reconnects and reloads the windows, whose CSP names
  // the one host they reach.
  ipcMain.handle(IpcChannel.ServersSave, async (_event, input: unknown) => {
    const before = await servers.target().catch(() => undefined)
    await servers.save(serverInput(input))
    await reconnect(servers, backend, before)
  })
  ipcMain.handle(IpcChannel.ServersSelect, async (_event, id: unknown) => {
    const before = await servers.target().catch(() => undefined)
    await servers.select(serverID(id))
    await reconnect(servers, backend, before)
  })
  ipcMain.handle(IpcChannel.ServersRemove, async (_event, id: unknown) => {
    const before = await servers.target().catch(() => undefined)
    const managed = await servers.managed()
    await servers.remove(serverID(id))
    // The server the app runs is stopped with it.
    if (managed?.id === id) await local.stop()
    await reconnect(servers, backend, before)
  })
  // The first run, and the button that starts it again: the app's own
  // server, kept as the one in use.
  ipcMain.handle(IpcChannel.LocalStart, async () => {
    const before = await servers.target().catch(() => undefined)
    await local.provide()
    await reconnect(servers, backend, before)
  })
  ipcMain.handle(IpcChannel.LocalCloudflare, async () => {
    if ((await servers.managed())?.active) return cloudflare.read()
  })
  ipcMain.handle(IpcChannel.LocalCloudflareSave, async (_event, input: unknown) => {
    if (!(await servers.managed())?.active) throw new Error('Cloudflare credentials must be configured on the active server.')
    const data = argumentsOf(input)
    cloudflare.save({ url: text(data.url), token: text(data.token), rootPath: text(data.rootPath) })
    await local.stop()
    await restartAndReload(backend)
  })
  ipcMain.handle(IpcChannel.LocalMacSandbox, () => local.macSandbox())
  ipcMain.handle(IpcChannel.LocalWorkspaceChooseFolder, async (event) => {
    if (!(await servers.managed())?.active) throw new Error('Choose a workspace folder on This Computer.')
    return (await pickDirectory(event.sender)) ?? null
  })
  ipcMain.handle(IpcChannel.LocalMacSandboxChooseRoot, async (event) =>
    (await pickDirectory(event.sender, local.macSandbox().rootPath)) ?? null)
  ipcMain.handle(IpcChannel.LocalMacSandboxSave, (_event, input: unknown) => {
    const data = argumentsOf(input)
    return local.saveMacSandbox({ url: text(data.url), token: data.token === undefined ? undefined : text(data.token), rootPath: text(data.rootPath) })
  })
  // The folder is read here and sent whole; the server reads it as a skill.
  ipcMain.handle(IpcChannel.SkillsImport, async (event) => {
    const source = await pickDirectory(event.sender)
    return source === undefined ? undefined : readSkillFolder(source)
  })
  // The profile the window acts as on the server in use: kept with the
  // server for the next start, and the next connection is named by it. The
  // server refuses a token for a profile it does not hold, or another
  // profile for a token that is not an operator's.
  ipcMain.handle(IpcChannel.ProfileSelect, async (_event, profile: unknown) => {
    await servers.selectProfile(text(profile))
    await backend.restart()
  })
  ipcMain.handle(IpcChannel.BrowserState, (_event, thread: unknown) => browser.state(text(thread)))
  ipcMain.handle(IpcChannel.BrowserPlace, (_event, thread: unknown, bounds: unknown) => browser.place(text(thread), validBounds(bounds)))
  ipcMain.handle(IpcChannel.BrowserOpen, (_event, thread: unknown, url: unknown) => browser.open(text(thread), typedPage(text(url))))
  ipcMain.handle(IpcChannel.BrowserNewTab, (_event, thread: unknown) => browser.openTab(text(thread), START_PAGE))
  ipcMain.handle(IpcChannel.BrowserStart, (_event, thread: unknown) => browser.start(text(thread)))
  ipcMain.handle(IpcChannel.BrowserSelectTab, (_event, thread: unknown, id: unknown) => browser.select(text(thread), tabId(id)))
  ipcMain.handle(IpcChannel.BrowserCloseTab, (_event, thread: unknown, id: unknown) => browser.close(text(thread), tabId(id)))
  ipcMain.handle(IpcChannel.BrowserForget, (_event, thread: unknown) => browser.forget(text(thread)))
  ipcMain.handle(IpcChannel.BrowserHandOver, (_event, from: unknown, to: unknown) => browser.handOver(text(from), text(to)))
  // The agent's browser tools, as the window hands their calls over: an
  // action that cannot be done is the agent's to read, not a failure here.
  ipcMain.handle(IpcChannel.BrowserDescribe, async (_event, thread: unknown, action: unknown, args: unknown) => {
    try {
      return await browser.describe(text(thread), text(action), argumentsOf(args))
    } catch (err) {
      if (err instanceof Refusal) return { refused: err.message }
      throw err
    }
  })
  ipcMain.handle(IpcChannel.BrowserAct, async (_event, thread: unknown, action: unknown, args: unknown, match: unknown, files: unknown): Promise<BrowserOutcome> => {
    try {
      const done = await browser.act(text(thread), text(action), argumentsOf(args), match === undefined ? undefined : text(match), browserFiles(files))
      return { ok: true, ...done }
    } catch (err) {
      return { ok: false, refused: err instanceof Refusal ? err.message : errorMessage(err) }
    }
  })
  ipcMain.handle(IpcChannel.BookmarksList, () => bookmarks.list())
  ipcMain.handle(IpcChannel.BookmarksAdd, (_event, url: unknown, title: unknown) => bookmarks.add(text(url), text(title)))
  ipcMain.handle(IpcChannel.BookmarksRemove, (_event, url: unknown) => bookmarks.remove(text(url)))
  ipcMain.handle(IpcChannel.HistoryCount, () => history.count())
  ipcMain.handle(IpcChannel.HistoryList, (_event, filter: unknown) => history.list(typeof filter === 'string' ? filter : ''))
  ipcMain.handle(IpcChannel.HistoryRemove, (_event, url: unknown) => history.remove(text(url)))
  ipcMain.handle(IpcChannel.HistoryClear, () => history.clear())
  ipcMain.handle(IpcChannel.BrowserSuggest, async (_event, query: unknown) => {
    const [visited, kept] = await Promise.all([history.entries(), bookmarks.list()])
    return suggest(text(query), visited, [...kept.own, ...kept.chrome.flatMap((c) => c.bookmarks)])
  })
  ipcMain.handle(IpcChannel.BrowserBack, (_event, thread: unknown) => browser.back(text(thread)))
  ipcMain.handle(IpcChannel.BrowserForward, (_event, thread: unknown) => browser.forward(text(thread)))
  ipcMain.handle(IpcChannel.BrowserReload, (_event, thread: unknown) => browser.reload(text(thread)))
  ipcMain.handle(IpcChannel.BrowserPermissionAnswer, (_event, id: unknown, allow: unknown) => browser.answer(askId(id), allow === true))
  ipcMain.handle(IpcChannel.ListModels, (_event, type: unknown, baseUrl: unknown, apiKey: unknown) => {
    if (!apiTypes.includes(type as ApiType)) throw new Error('expected an API type')
    if (typeof baseUrl !== 'string' || typeof apiKey !== 'string') throw new Error('expected a base URL and an API key')
    return listModels(net.fetch, type as ApiType, baseUrl, apiKey)
  })
  ipcMain.handle(IpcChannel.Balance, (_event, baseUrl: unknown, apiKey: unknown) => providerBalance(net.fetch, text(baseUrl), text(apiKey)))
  ipcMain.handle(IpcChannel.UpdateState, () => updater.state)
  // A check the person asks for also lists betas; the automatic ones in the
  // updater look at stable releases only.
  ipcMain.handle(IpcChannel.UpdateCheck, () => updater.check({ prerelease: true }))
  ipcMain.handle(IpcChannel.UpdateDownload, () => updater.download())
  ipcMain.handle(IpcChannel.UpdateRestart, () => updater.restart())
  ipcMain.handle(IpcChannel.Notify, (_event, notice: unknown) => {
    const n = notice as ThreadNotice
    showNotice({ threadId: text(n?.threadId), title: text(n?.title), body: text(n?.body) }, (threadId) => send(IpcChannel.NoticeClicked, threadId))
  })
  ipcMain.handle(IpcChannel.SetBadge, (_event, count: unknown) => {
    if (!Number.isInteger(count) || (count as number) < 0) throw new Error('expected a count')
    setBadge(count as number)
  })
  // The renderer says what is on screen; the main process watches the window
  // and the idle clock itself and keeps the time in the server's database.
  ipcMain.on(IpcChannel.PresenceContext, (_event, context: unknown) => presence.setContext(presenceContext(context)))
  ipcMain.on(IpcChannel.PresenceAck, (_event, ack: unknown) => {
    const answer = presenceAck(ack)
    if (answer) presence.onAck(answer)
  })
  ipcMain.handle(IpcChannel.SaveFile, (event, name: unknown, content: unknown) => saveFile(event.sender, basename(text(name)), text(content)))
  ipcMain.handle(IpcChannel.OpenPath, async (_event, path: unknown) => {
    if (typeof path !== 'string' || !isAbsolute(path)) throw new Error('expected an absolute path')
    const err = await shell.openPath(path)
    if (err) throw new Error(err)
  })
  ipcMain.handle(IpcChannel.RevealFile, (_event, path: unknown) => {
    shell.showItemInFolder(absolute(path))
  })
  ipcMain.handle(IpcChannel.ContextMenu, (event, items: unknown) => contextMenu(event.sender, menuItems(items)))
  ipcMain.handle(IpcChannel.SetColorScheme, (_event, scheme: unknown) => {
    if (!colorSchemes.includes(scheme as ColorScheme)) throw new Error('expected system, light or dark')
    nativeTheme.themeSource = scheme as ColorScheme
  })
  ipcMain.handle(IpcChannel.SetAppIcon, (_event, theme: unknown) => {
    if (!appThemes.includes(theme as AppTheme)) throw new Error(`expected one of: ${appThemes.join(', ')}`)
    setAppIcon(theme as AppTheme)
  })
  ipcMain.handle(IpcChannel.PlayBreakout, () => showBreakoutOverlay())
  ipcMain.handle(IpcChannel.RadarFocus, () => db.get('radar.focus') ?? '')
  ipcMain.handle(IpcChannel.RadarSaveFocus, (_event, focus: unknown) => db.set('radar.focus', text(focus)))

  const send = (channel: string, ...args: unknown[]) => {
    for (const win of BrowserWindow.getAllWindows()) win.webContents.send(channel, ...args)
  }
  backend.on('state', (state: BackendState) => send(IpcChannel.BackendChanged, state))
  browser.on('state', (thread: string, state: BrowserState) => send(IpcChannel.BrowserChanged, thread, state))
  browser.on('used', (thread: string) => send(IpcChannel.BrowserUsed, thread))
  browser.on('downloaded', (thread: string, download: BrowserDownload) => send(IpcChannel.BrowserDownloaded, thread, download))
  browser.on('permission', (thread: string, permission: BrowserPermission) => send(IpcChannel.BrowserPermissionAsked, thread, permission))
  browser.on('permissionClosed', (thread: string, id: number) => send(IpcChannel.BrowserPermissionClosed, thread, id))
  updater.on('state', (state: UpdateState) => send(IpcChannel.UpdateChanged, state))
}

/** Writes text where the user chooses; undefined when they cancel. */
async function saveFile(sender: Electron.WebContents, name: string, content: string): Promise<string | undefined> {
  const opts: Electron.SaveDialogOptions = { defaultPath: join(app.getPath('documents'), name) }
  const win = BrowserWindow.fromWebContents(sender)
  const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
  if (res.canceled || !res.filePath) return undefined
  await writeFile(res.filePath, content)
  return res.filePath
}

async function pickDirectory(sender: Electron.WebContents, defaultPath?: string): Promise<string | undefined> {
  const opts: Electron.OpenDialogOptions = { properties: ['openDirectory', 'createDirectory'], defaultPath }
  const win = BrowserWindow.fromWebContents(sender)
  const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
  return res.canceled ? undefined : res.filePaths[0]
}

function validBounds(value: unknown): BrowserBounds | undefined {
  if (value === undefined || value === null) return undefined
  const b = value as BrowserBounds
  const whole = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0
  if (!whole(b.x) || !whole(b.y) || !whole(b.width) || !whole(b.height)) throw new Error('expected bounds')
  return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }
}

function absolute(value: unknown): string {
  if (typeof value !== 'string' || !isAbsolute(value)) throw new Error('expected an absolute path')
  return value
}

function tabId(value: unknown): number {
  if (!Number.isInteger(value)) throw new Error('expected a tab id')
  return value as number
}

/** The id of a page's question, as the panel answers it. */
function askId(value: unknown): number {
  if (!Number.isInteger(value)) throw new Error('expected a question id')
  return value as number
}

function serverInput(value: unknown): ServerInput {
  const v = value as Partial<ServerInput> | null
  const id = v?.id
  if (id !== undefined && typeof id !== 'string') throw new Error('expected a server')
  return { id, name: text(v?.name), url: text(v?.url), token: text(v?.token), accessClientId: text(v?.accessClientId), accessClientSecret: text(v?.accessClientSecret) }
}

function serverID(value: unknown): string {
  const id = text(value)
  if (!id) throw new Error('expected a server')
  return id
}

/** A tool call's arguments, as the server passed them on. */
function argumentsOf(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('expected arguments')
  return value as Record<string, unknown>
}

function browserFiles(value: unknown): BrowserFile[] {
  if (!Array.isArray(value)) throw new Error('expected files')
  return value.map((f: Partial<BrowserFile> | null) => ({ name: text(f?.name), mimeType: text(f?.mimeType), data: text(f?.data) }))
}

/** Reconnects and reloads the windows when what the window connects to
 * changed: another address, token or Access token, or none. */
async function reconnect(servers: ServerStore, backend: Backend, before: ServerTarget | undefined): Promise<void> {
  const after = await servers.target().catch(() => undefined)
  if (sameTarget(before, after)) return
  await restartAndReload(backend)
}

async function restartAndReload(backend: Backend): Promise<void> {
  await backend.restart()
  for (const win of BrowserWindow.getAllWindows()) win.webContents.reload()
}

function sameTarget(a: ServerTarget | undefined, b: ServerTarget | undefined): boolean {
  if (!a || !b) return a === b
  return a.url === b.url && a.token === b.token && a.access?.clientId === b.access?.clientId && a.access?.clientSecret === b.access?.clientSecret
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error('expected a string')
  return value
}

/** The conversation on screen, or null when the window shows none. A payload
 * that is not one is read as none: the window saying what it shows must not be
 * able to throw inside the main process. */
function presenceContext(value: unknown): PresenceContext | null {
  if (value === null || typeof value !== 'object') return null
  const context = value as Partial<PresenceContext>
  if (typeof context.threadId !== 'string' || typeof context.workspaceId !== 'string') return null
  if (!context.threadId) return null
  return { threadId: context.threadId, workspaceId: context.workspaceId }
}

/** The renderer's answer to one batch of stretches. */
function presenceAck(value: unknown): PresenceAck | null {
  const ack = value as Partial<PresenceAck> | null
  if (!ack || typeof ack.batch !== 'string') return null
  const outcome = ack.outcome
  if (outcome !== 'wrote' && outcome !== 'refused' && outcome !== 'failed') return null
  return { batch: ack.batch, outcome }
}

function menuItems(items: unknown): ContextMenuItem[] {
  if (!Array.isArray(items) || !items.every((i) => typeof i?.id === 'string' && typeof i?.label === 'string')) {
    throw new Error('expected menu items with an id and a label')
  }
  return items as ContextMenuItem[]
}

/** Pops a menu up at the pointer in the window that asked. The menu's
 * callback can run before the chosen item's click, so the close waits a
 * moment before settling on no choice. */
function contextMenu(sender: WebContents, items: ContextMenuItem[]): Promise<string | undefined> {
  return new Promise((resolve) => {
    const menu = Menu.buildFromTemplate(items.map((i) => ({ label: i.label, click: () => resolve(i.id) })))
    menu.popup({ window: BrowserWindow.fromWebContents(sender) ?? undefined, callback: () => setTimeout(() => resolve(undefined), 100) })
  })
}
