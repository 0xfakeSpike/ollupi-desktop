// Main process entry: app lifecycle only. It wires the server the window
// connects to, IPC and the window together; each concern lives in its own
// module. The window connects to a saved remote server or to the local
// Ollupi process managed by Desktop.

import { app, Menu, net, safeStorage, session } from 'electron'
import { join } from 'node:path'
import { IpcChannel } from '../shared/ipc'
import { Backend } from './backend/backend'
import { LocalCloudflareStore } from './backend/cloudflare'
import { serverRefusal, serverSources, ServerStore, sendAccessToken } from './backend/servers'
import { Db, thisDevice } from './db'
import { Bookmarks } from './browser/bookmarks'
import { AgentBrowser } from './browser/browser'
import { History } from './browser/history'
import { Permissions } from './browser/permissions'
import { registerIpc } from './ipc'
import { LocalServer } from './localServer'
import { registerAppScheme, serveRenderer } from './protocol'
import { Presence } from './presence/presence'
import { AppUpdater, bundleOf } from './update'
import { broadcast, createMainWindow, showBreakoutOverlay, showMainWindow } from './window'
import { setAppIcon } from './appIcon'

registerAppScheme()

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  const browser = new AgentBrowser(new Permissions(join(app.getPath('userData'), 'browser-permissions.json')))
  const bookmarks = new Bookmarks(join(app.getPath('userData'), 'bookmarks.json'), join(app.getPath('appData'), 'Google', 'Chrome'))
  const history = new History(join(app.getPath('userData'), 'history.json'))
  // Every page a tab opens, the person's or an agent's.
  const noted = (work: Promise<void>) => void work.catch((err: unknown) => console.error('browser history not kept', err))
  browser.on('visited', (url: string, title: string) => noted(history.visit(url, title)))
  browser.on('titled', (url: string, title: string) => noted(history.title(url, title)))
  // What the app needs before it connects: the servers it may connect to,
  // and this Mac's id as their device. Kept in the app's own SQLite, in
  // plain text.
  const db = new Db(join(app.getPath('userData'), 'settings.sqlite'))
  const device = thisDevice(db)
  const servers = new ServerStore(db)
  const ollupiHome = process.env.OLLUPI_HOME || join(app.getPath('home'), '.ollupi')
  const cloudflare = new LocalCloudflareStore(ollupiHome, db, (encrypted) => safeStorage.decryptString(encrypted))
  const binDir = app.isPackaged ? join(process.resourcesPath, 'bin') : join(app.getAppPath(), 'resources', 'bin')
  const devPort = (name: string): number | undefined => {
    const value = !app.isPackaged && process.env[name]
    return value ? Number(value) : undefined
  }
  const local = new LocalServer({
    binary: join(binDir, 'ollupi'),
    sandboxBinary: join(binDir, 'ollupi-sandbox-macos'),
    port: devPort('OLLUPI_DEV_ENGINE_PORT'),
    sandboxPort: devPort('OLLUPI_DEV_SANDBOX_PORT'),
    sandboxWorkspace: process.env.OLLUPI_MAC_SANDBOX_WORKSPACE || undefined,
    prepareCloudflare: () => cloudflare.migrate(),
    home: ollupiHome,
    logFile: join(app.getPath('logs'), 'local-server.log'),
    servers,
  })
  const backend = new Backend({
    // The Access headers go to the server in use from the first request the
    // window makes to it, and to no other host. The server this app runs is
    // started first, when it is the one in use.
    target: async () => {
      await local.ensure()
      const target = await servers.target()
      sendAccessToken(session.defaultSession.webRequest, target)
      return target
    },
    refusal: (target) => serverRefusal(net.fetch, target),
  })
  const updater = new AppUpdater({
    fetch: net.fetch,
    version: app.getVersion(),
    arch: process.arch,
    bundle: app.isPackaged ? bundleOf(app.getPath('exe')) : undefined,
    staging: join(app.getPath('userData'), 'update'),
    quit: () => app.quit(),
  })
  // Counts the time the person spends with a conversation on screen, and keeps
  // it in the server's database beside the threads it belongs to. It writes
  // through a window's connection rather than holding one of its own.
  const presence = new Presence(backend, { send: (batch) => broadcast(IpcChannel.PresenceRows, batch) })

  app.on('second-instance', () => showMainWindow())
  // Closing the window hides it on macOS, until the app quits.
  const keepOnClose = () => process.platform === 'darwin' && !stopping

  void app.whenReady().then(async () => {
    // A packaged app takes its icon from the bundle; in development the Dock
    // would show Electron's until the interface sets its theme's, so it takes
    // the brand's from the start.
    if (!app.isPackaged) setAppIcon('dusk')
    serveRenderer(join(import.meta.dirname, '../renderer'), async () => {
      // A saved server this Mac cannot read loads no page: the failure
      // screen says what to do about it.
      const target = await servers.target().catch(() => undefined)
      return target ? serverSources(target) : []
    })
    registerIpc(backend, servers, local, browser, bookmarks, history, updater, presence, device, cloudflare, db)
    // Resolve the active address before loading the renderer's connection policy.
    await backend.start()
    // The interface places its panels as they mount; a window that is
    // loading again has none yet, so no tab stays over the empty screen.
    const newWindow = () => {
      const win = createMainWindow(keepOnClose)
      win.webContents.on('did-start-loading', () => browser.hide())
      return win
    }
    newWindow()
    if (process.platform === 'darwin') showBreakoutOverlay()
    if (process.platform === 'darwin') {
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([
          {
            label: app.name,
            submenu: [
              { role: 'about', label: `关于 ${app.name}` },
              {
                label: '检查更新…',
                click: () => {
                  if (!showMainWindow()) newWindow()
                  void updater.check()
                },
              },
              { type: 'separator' },
              { role: 'services', label: '服务' },
              { type: 'separator' },
              { role: 'hide', label: `隐藏 ${app.name}` },
              { role: 'hideOthers', label: '隐藏其他' },
              { role: 'unhide', label: '全部显示' },
              { type: 'separator' },
              { role: 'quit', label: `退出 ${app.name}` },
            ],
          },
          { role: 'editMenu', label: '编辑' },
          {
            label: '视图',
            submenu: [
              { role: 'reload', label: '重新载入' },
              { role: 'forceReload', label: '强制重新载入' },
              ...(!app.isPackaged ? [{ role: 'toggleDevTools' as const, label: '开发者工具' }] : []),
              { type: 'separator' },
              { role: 'resetZoom', label: '实际大小' },
              { role: 'zoomIn', label: '放大' },
              { role: 'zoomOut', label: '缩小' },
              { type: 'separator' },
              { role: 'togglefullscreen', label: '进入全屏幕' },
            ],
          },
          { role: 'windowMenu', label: '窗口' },
        ]),
      )
      app.dock?.setMenu(
        Menu.buildFromTemplate([
          {
            label: '显示主窗口',
            click: () => {
              if (!showMainWindow()) newWindow()
            },
          },
          { type: 'separator' },
          {
            label: '检查更新…',
            click: () => {
              if (!showMainWindow()) newWindow()
              void updater.check()
            },
          },
        ]),
      )
    }
    updater.start()
    presence.start()
    app.on('activate', () => {
      if (!showMainWindow()) newWindow()
    })
  })

  // On macOS the app stays while no window shows, as Mac apps do.
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  // Quitting (menu, Cmd+Q, or the SIGINT/SIGTERM Electron turns into a quit)
  // waits for the last stretches and the history, then installs a
  // downloaded update.
  let stopping = false
  app.on('before-quit', (event) => {
    if (stopping) return
    stopping = true
    event.preventDefault()
    // The server this app runs goes with it.
    // Quit again from a fresh task: re-quitting from a microtask while this
    // quit unwinds hangs Electron when a window-all-closed listener exists.
    // The last stretches go to the server through the window before it goes,
    // so presence stops first.
    void presence.stop().finally(() =>
      history.flush().finally(() => local.stop()).finally(() => {
        updater.install()
        setTimeout(() => app.quit(), 0)
      }),
    )
  })
}
