import { BrowserWindow, dialog, nativeTheme, screen, shell } from 'electron'
import themes from '@ollupi/ui/themes.json'
import { join } from 'node:path'
import { isWebPage } from './browser/address'
import { rendererURL } from './protocol'

let breakoutWin: BrowserWindow | undefined

/** keepOnClose: whether closing the window only hides it. On macOS the app
 * lives on without windows, and a hidden window keeps the renderer, its
 * connection and what it tells the person (notifications, the Dock badge),
 * the conversations' browser tabs too; it shows again from the Dock. Only
 * quitting closes it. */
export function createMainWindow(keepOnClose: () => boolean): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 860,
    minHeight: 560,
    show: false,
    title: 'Ollupi',
    titleBarStyle: 'hiddenInset',
    // Centred on the sidebar's 40px top row (h-10).
    trafficLightPosition: { x: 16, y: 14 },
    // --ol-ground from the centralized palette (packages/ui/tokens/themes.json).
    backgroundColor: nativeTheme.shouldUseDarkColors ? themes.dusk.dark.ground : themes.dusk.light.ground,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // Chromium's PDF viewer, which the files panel shows a PDF in.
      plugins: true,
    },
  })
  win.once('ready-to-show', () => win.show())
  win.on('close', (event) => {
    if (!keepOnClose()) return
    event.preventDefault()
    // A full-screen window hidden as it is leaves its empty Space behind.
    if (win.isFullScreen()) {
      win.once('leave-full-screen', () => win.hide())
      win.setFullScreen(false)
    } else {
      win.hide()
    }
  })

  // Links open in the user's browser; the window never navigates away.
  const external = (url: string) => {
    if (isWebPage(url)) void shell.openExternal(url)
  }
  win.webContents.setWindowOpenHandler(({ url }) => {
    external(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (url === win.webContents.getURL()) return
    event.preventDefault()
    external(url)
  })

  void win.loadURL(process.env.ELECTRON_RENDERER_URL ?? rendererURL)
  watchTheInterface(win)
  return win
}

/** A renderer that stops answering leaves a window that takes clicks and
 * does nothing, and no notice inside it can help: the page is the thing
 * stuck. The agent, the conversations and their browser tabs run outside
 * it, so reloading the interface reconnects them. Ask first — the page may
 * be finishing long work and recover — but reload a renderer that is gone
 * without asking, since there is nothing left on screen to look at. */
function watchTheInterface(win: BrowserWindow): void {
  let asking = false
  let reloadedAt = 0
  let askAgain: ReturnType<typeof setTimeout> | undefined
  const stopAsking = () => {
    clearTimeout(askAgain)
    askAgain = undefined
  }
  const ask = () => {
    if (asking) return
    asking = true
    // A hang names its process for whoever reads the log afterwards: the
    // page cannot write one while it is stuck.
    console.error('the interface stopped responding', win.webContents.getOSProcessId())
    void dialog
      .showMessageBox({
        type: 'warning',
        message: 'The interface stopped responding.',
        detail: 'The agent and its conversations keep running. Reloading reconnects the interface and returns to this conversation.',
        buttons: ['Reload interface', 'Wait'],
        defaultId: 0,
        cancelId: 1,
      })
      .then(({ response }) => {
        asking = false
        if (response === 0) {
          stopAsking()
          win.webContents.reload()
        } else {
          // Waiting is a hope, not an answer: ask again if it does not come
          // true.
          askAgain = setTimeout(ask, 60_000)
        }
      })
  }
  win.webContents.on('unresponsive', ask)
  win.webContents.on('responsive', stopAsking)
  win.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return
    console.error('the interface is gone', details.reason, details.exitCode)
    // Reloading is the only way back; one that dies again straight away is
    // not helped by reloading it again.
    if (Date.now() - reloadedAt < 30_000) return
    reloadedAt = Date.now()
    win.webContents.reload()
  })
}

/** Brings the main window back, hidden or minimized; false when there is
 * none. */
export function showMainWindow(): boolean {
  const win = BrowserWindow.getAllWindows().find((w) => w !== breakoutWin)
  if (!win) return false
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  return true
}

/** One message to every window's interface. No windows: nobody hears it, and
 * the caller keeps what it was holding. */
export function broadcast<T>(channel: string, payload: T): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (win !== breakoutWin) win.webContents.send(channel, payload)
  }
}

/** Transparent, frameless, click-through overlay anchored to the bottom edge
 * of the primary display so the 3D Dusk Wolf literally breaks out of the
 * screen bezel over the user's real desktop wallpaper. */
export function showBreakoutOverlay(): void {
  if (breakoutWin && !breakoutWin.isDestroyed()) {
    breakoutWin.close()
    breakoutWin = undefined
  }
  const { bounds } = screen.getPrimaryDisplay()
  const width = 520
  const height = 560
  const x = Math.round(bounds.x + (bounds.width - width) / 2)
  const y = Math.round(bounds.y + bounds.height - height)
  const win = new BrowserWindow({
    x,
    y,
    width,
    height,
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable: false,
    alwaysOnTop: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  })
  breakoutWin = win
  win.setIgnoreMouseEvents(true, { forward: true })
  if (process.platform === 'darwin') {
    win.setAlwaysOnTop(true, 'screen-saver')
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  }
  const base = process.env.ELECTRON_RENDERER_URL ?? rendererURL
  const sep = base.includes('?') ? '&' : '?'
  void win.loadURL(`${base}${sep}mode=breakout`)
  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) win.showInactive()
  })
  const timer = setTimeout(() => {
    if (!win.isDestroyed()) win.close()
  }, 3300)
  win.on('closed', () => {
    clearTimeout(timer)
    if (breakoutWin === win) breakoutWin = undefined
  })
}
