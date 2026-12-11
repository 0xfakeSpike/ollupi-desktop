// The session keeps the renderer connected to the gateway: it follows the
// server the main process hands out, connects when there is one, reconnects
// with backoff when the socket drops, and starts over with the new address
// and token when the server in use changes. Every connection says it is
// from this Mac and declares the app's browser as tools it runs. On every
// connection it binds each domain, then has the shell's domains sync before
// the window appears and the rest beside it; when the connection ends each
// domain drops what only held for it, another server takes everything.

import { errorMessage, OllupiClient, type Inspector } from '@ollupi/client'
import { PROTOCOL_SHA256 } from '@ollupi/protocol'
import { browserProvider } from '../../../shared/browserTools'
import type { AppInfo, BackendState } from '../../../shared/ipc'
import { conversationDomain } from '../domains/conversation'
import { cronDomain } from '../domains/cron'
import { deviceDomain, setDevice } from '../domains/device'
import { catalogDomain } from '../domains/catalog'
import { modelsDomain } from '../domains/models'
import { noticesDomain, notify } from '../domains/notices'
import { notificationsDomain } from '../domains/notifications'
import { requestsDomain } from '../domains/requests'
import { settingsDomain } from '../domains/settings'
import { profileDomain } from '../domains/profile'
import { skillsDomain } from '../domains/skills'
import { threadsDomain } from '../domains/threads'
import { environmentsDomain } from '../domains/environments'
import { todosDomain } from '../domains/todos'
import { workspacesDomain } from '../domains/workspaces'
import { t } from '../i18n'
import { desktop } from '../platform/desktop'
import { setClient, useConnection } from './connection'
import type { Domain } from './domain'

type ReadyBackend = Extract<BackendState, { status: 'ready' }>

// Read once the shell is usable: the open conversation first, alone, so
// nothing competes with what the person is looking at; then everything else
// that can arrive beside the window: the catalog, the tasks, the skills, the
// todos, and the calls handed to this Mac. The shell is what the window
// cannot draw without: the profile, the environments and workspaces, the
// thread list, the models and the settings. It is read before the window
// appears, in the order each part stands on (threads are listed per
// workspace, so workspaces come first).
const besideConversation: Domain[] = [catalogDomain, cronDomain, skillsDomain, todosDomain, deviceDomain]
/** Every domain, for what a connection's end does to each. */
const domains: Domain[] = [profileDomain, environmentsDomain, workspacesDomain, threadsDomain, conversationDomain, requestsDomain, noticesDomain, notificationsDomain, modelsDomain, catalogDomain, cronDomain, settingsDomain, skillsDomain, todosDomain, deviceDomain]
const CLIENT_INFO = { name: 'ollupi-desktop', version: '0.2.0' }
const MAX_BACKOFF_MS = 5000

let current: { client: OllupiClient; unbind: () => void } | undefined
/** Bumped on every backend change; a connect loop from an older epoch stops. */
let epoch = 0
let started = false
/** This Mac and the tools it runs, as every connection declares them. */
let device: { device: NonNullable<AppInfo['device']>; tools: [typeof browserProvider] } | undefined

export async function startSession(): Promise<void> {
  if (started) return
  started = true
  const mac = (await desktop.info()).device
  device = mac && { device: mac, tools: [browserProvider] }
  setDevice(mac?.id)
  desktop.backend.onState(onBackend)
  onBackend(await desktop.backend.state())
}

/** The server the stores hold. A restart of it keeps them; another server
 * takes them away. */
let held: { url: string; token: string } | undefined

function onBackend(state: BackendState): void {
  const mine = ++epoch
  const ready = state.status === 'ready' ? state : undefined
  // A backend that is starting or stopping between connections says nothing
  // about which server it is: the window keeps what it shows, as it does
  // through a restart. A ready state names the server, and one that differs
  // from the held one takes everything with it.
  const same = !!ready && held?.url === ready.url && held.token === ready.token
  const clear = (!!ready && !same) || state.status === 'unset'
  if (ready) held = { url: ready.url, token: ready.token }
  useConnection.setState({ backend: state, ...(clear ? { synced: false } : {}) })
  drop(clear)
  if (ready) void connect(ready, mine, 'connecting')
  else useConnection.setState({ gateway: 'idle' })
}

// Dev builds check every message against the contract (gateway/contract.ts).
const inspector: Promise<Inspector | undefined> = import.meta.env.DEV
  ? import('./contract').then((m) => m.contractInspector())
  : Promise.resolve(undefined)

async function connect(backend: ReadyBackend, mine: number, status: 'connecting' | 'reconnecting'): Promise<void> {
  for (let attempt = 0; mine === epoch; attempt++) {
    useConnection.setState({ gateway: status })
    try {
      const client = await OllupiClient.connect({ url: backend.url, token: backend.token, clientInfo: CLIENT_INFO, device, inspector: await inspector })
      if (mine !== epoch) return client.close()
      const server = client.protocolSha256
      useConnection.setState({ contractMismatch: server === PROTOCOL_SHA256 ? undefined : { server, ui: PROTOCOL_SHA256 } })
      attach(client)
      // The shell first, so the window appears while the rest is read.
      await profileDomain.sync?.(client)
      await Promise.all([environmentsDomain.sync?.(client), workspacesDomain.sync?.(client)])
      await threadsDomain.sync?.(client)
      await Promise.all([modelsDomain.sync?.(client), settingsDomain.sync?.(client)])
      if (client.isClosed) throw new Error('the connection closed while syncing')
      // Only now: a close during the sync fails it, and this loop tries
      // again; a second loop beside it would have the two connections
      // replace each other at the gateway, which keeps one per user.
      watchClose(client, backend, mine)
      useConnection.setState({ gateway: 'connected', lastError: undefined, synced: true })
      syncRest(client, mine)
      return
    } catch (err) {
      if (mine !== epoch) return
      drop(false)
      status = 'reconnecting'
      useConnection.setState({ gateway: status, lastError: errorMessage(err) })
      // A refused WebSocket only says 1006; the server's refusal comes back
      // as the failed state, which ends this loop.
      void desktop.backend.check().catch(() => {})
      await new Promise((r) => setTimeout(r, Math.min(MAX_BACKOFF_MS, 250 * 2 ** attempt)))
    }
  }
}

function attach(client: OllupiClient): void {
  const unbinds = domains.map((d) => d.bind?.(client) ?? (() => {}))
  current = { client, unbind: () => unbinds.forEach((u) => u()) }
  setClient(client)
}

function watchClose(client: OllupiClient, backend: ReadyBackend, mine: number): void {
  client.onClose((reason) => {
    if (current?.client !== client) return
    drop(false)
    if (mine !== epoch) return
    useConnection.setState({ gateway: 'reconnecting', lastError: reason })
    void connect(backend, mine, 'reconnecting')
  })
}

/** Reads what the shell can appear without, once it has: the open
 * conversation first, then the rest together. A failure says so once and
 * leaves that data as it is; another connection's sync reads it again. */
function syncRest(client: OllupiClient, mine: number): void {
  void (async () => {
    await Promise.resolve(conversationDomain.sync?.(client)).catch(() => undefined)
    if (mine !== epoch || client.isClosed) return
    const results = await Promise.allSettled(besideConversation.map((d) => d.sync?.(client)))
    if (mine !== epoch || client.isClosed) return
    const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
    if (failed) notify(t().errors.failed(t().errors.partialSync, errorMessage(failed.reason)))
  })()
}

/** Lets the connection go. clear: another server, or none, so nothing of
 * this one stays; otherwise what it brought stays on screen until the next
 * sync replaces it. */
function drop(clear: boolean): void {
  const c = current
  if (!c) {
    if (clear) for (const d of domains) d.disconnect?.()
    return
  }
  current = undefined
  setClient(undefined)
  c.unbind()
  c.client.close()
  for (const d of domains) (clear ? d.disconnect?.() : d.closed?.())
}
