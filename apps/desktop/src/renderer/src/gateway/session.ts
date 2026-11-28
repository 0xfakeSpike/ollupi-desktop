// The session keeps the renderer connected to the gateway: it follows the
// server the main process hands out, connects when there is one, reconnects
// with backoff when the socket drops, and starts over with the new address
// and token when the server in use changes. Every connection says it is
// from this Mac and declares the app's browser as tools it runs. On every
// connection it binds each domain, then has each sync; when the connection
// ends each domain drops what only held for it.

import { errorMessage, OllupiClient, type Inspector } from '@ollupi/client'
import { PROTOCOL_SHA256 } from '@ollupi/protocol'
import { browserProvider } from '../../../shared/browserTools'
import type { AppInfo, BackendState } from '../../../shared/ipc'
import { conversationDomain } from '../domains/conversation'
import { cronDomain } from '../domains/cron'
import { deviceDomain, setDevice } from '../domains/device'
import { catalogDomain } from '../domains/catalog'
import { modelsDomain } from '../domains/models'
import { noticesDomain } from '../domains/notices'
import { notificationsDomain } from '../domains/notifications'
import { requestsDomain } from '../domains/requests'
import { settingsDomain } from '../domains/settings'
import { profileDomain } from '../domains/profile'
import { mcpDomain } from '../domains/mcp'
import { skillsDomain } from '../domains/skills'
import { threadsDomain } from '../domains/threads'
import { toolsDomain } from '../domains/tools'
import { environmentsDomain } from '../domains/environments'
import { todosDomain } from '../domains/todos'
import { workspacesDomain } from '../domains/workspaces'
import { desktop } from '../platform/desktop'
import { setClient, useConnection } from './connection'
import type { Domain } from './domain'

type ReadyBackend = Extract<BackendState, { status: 'ready' }>

// Sync runs in this order: threads are listed per workspace, so workspaces
// come first; the calls handed to this Mac last, once the rest is on screen.
const domains: Domain[] = [profileDomain, environmentsDomain, workspacesDomain, threadsDomain, conversationDomain, requestsDomain, noticesDomain, notificationsDomain, modelsDomain, catalogDomain, toolsDomain, cronDomain, settingsDomain, mcpDomain, skillsDomain, todosDomain, deviceDomain]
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

function onBackend(state: BackendState): void {
  useConnection.setState({ backend: state })
  const mine = ++epoch
  drop()
  if (state.status === 'ready') void connect(state, mine, 'connecting')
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
      for (const d of domains) await d.sync?.(client)
      if (client.isClosed) throw new Error('the connection closed while syncing')
      // Only now: a close during the sync fails it, and this loop tries
      // again; a second loop beside it would have the two connections
      // replace each other at the gateway, which keeps one per user.
      watchClose(client, backend, mine)
      useConnection.setState({ gateway: 'connected', lastError: undefined, synced: true })
      return
    } catch (err) {
      if (mine !== epoch) return
      drop()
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
    drop()
    if (mine !== epoch) return
    useConnection.setState({ gateway: 'reconnecting', lastError: reason })
    void connect(backend, mine, 'reconnecting')
  })
}

function drop(): void {
  const c = current
  if (!c) return
  current = undefined
  setClient(undefined)
  c.unbind()
  c.client.close()
  for (const d of domains) d.disconnect?.()
}
