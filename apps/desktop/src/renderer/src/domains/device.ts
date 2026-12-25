// The calls the server hands this Mac: the browser tools the window
// declared at initialize (shared/browserTools). The server makes no
// request of the window for them. A call that waits for this device is an
// item whose client row names it, seen on item/changed and, after every
// connect, in clientTool/list; the window answers each stage once, with
// ordinary requests: clientTool/describe says what a described call would
// do, so the server can judge it by the tab's site, and clientTool/result
// ends the call with what it did. The waits are the server's, so a call
// handed over while the window was away is still there when it connects,
// for two minutes; then the server fails it.
//
// An action runs once. A call is noted in this window's storage before it
// runs and forgotten once its result is in: one found noted on a later
// start was cut off by the app quitting, and is answered as not known to
// have run, never run again.

import { ErrorCode, GatewayLimits, type ClientToolResultParams, type ItemChangedNotification, type ItemRow } from '@ollupi/protocol'
import { ConnectionClosedError, errorMessage, RpcError, type OllupiClient } from '@ollupi/client'
import { browserAction } from '../../../shared/browserTools'
import type { BrowserFile } from '../../../shared/ipc'
import type { Domain } from '../gateway/domain'
import { desktop } from '../platform/desktop'
import { radarAllows, radarFeed } from './radar'

/** This Mac's device id; undefined where the window declares no tools. */
let device: string | undefined

export function setDevice(id: string | undefined): void {
  device = id
}

/** The connection results go out on: an action that ends after its own
 * connection dropped answers on the next. */
let current: OllupiClient | undefined

/** The stages taken up by this window: each is answered once. */
const taken = new Set<string>()
/** Results the server did not get, as when the connection dropped: sent
 * again on the next connection, not run again. */
const unsent = new Map<string, ClientToolResultParams>()

const RUNNING = 'ollupi.device.running'

/** One message carries so much, and the server reads no more than
 * deviceOutputBytes of text: a page read back or a screenshot can be larger
 * than either bound, and a message that big is never sent at all. */
const OUTPUT_BYTES = GatewayLimits.deviceOutputBytes
const RESULT_BYTES = GatewayLimits.messageBytes - 64 * 1024
const encoder = new TextEncoder()

/** The text, cut where a device result stops being read. */
function fit(text: string): string {
  if (encoder.encode(text).length <= OUTPUT_BYTES) return text
  const cut = new TextDecoder().decode(encoder.encode(text).slice(0, OUTPUT_BYTES))
  return `${cut}\n… (the page is longer than a device result may carry)`
}

/** The result, or the error that says why it cannot be carried: a full-page
 * image is the usual reason, and it would otherwise never be answered. */
function carried(result: ClientToolResultParams): ClientToolResultParams {
  const bytes = encoder.encode(JSON.stringify(result)).length
  if (bytes <= RESULT_BYTES) return result
  return {
    threadId: result.threadId,
    itemId: result.itemId,
    error: `what this produced is ${mib(bytes)} MiB, more than the ${mib(RESULT_BYTES)} MiB a device result can carry; a full-page screenshot is the usual cause. Take a snapshot of the page instead, or a smaller view.`,
  }
}

const mib = (bytes: number): string => (bytes / (1024 * 1024)).toFixed(1)

function running(): string[] {
  try {
    const kept = JSON.parse(localStorage.getItem(RUNNING) ?? '[]') as unknown
    return Array.isArray(kept) ? kept.filter((k): k is string => typeof k === 'string') : []
  } catch {
    return []
  }
}

function note(key: string, on: boolean): void {
  try {
    const keys = running().filter((k) => k !== key)
    localStorage.setItem(RUNNING, JSON.stringify(on ? [...keys, key] : keys))
  } catch {
    // Without storage a call cut off by a quit is not told apart; the
    // server fails it at its deadline, saying it may have run.
  }
}

/** The stage the item waits at for this device, if it does. */
function open(item: ItemRow): 'describe' | 'call' | undefined {
  const c = item.client
  if (!c || !device || c.deviceId !== device) return undefined
  if (c.stage === 'describe' && !c.described && item.status === 'pending') return 'describe'
  if (c.stage === 'call' && item.status === 'inProgress') return 'call'
  return undefined
}

function take(client: OllupiClient, threadId: string, item: ItemRow): void {
  const stage = open(item)
  if (!stage) return
  const key = `${threadId}/${item.id}/${stage}`
  if (taken.has(key)) return
  taken.add(key)
  void answer(client, threadId, item, stage, key)
}

async function answer(client: OllupiClient, threadId: string, item: ItemRow, stage: 'describe' | 'call', key: string): Promise<void> {
  const base = { threadId, itemId: item.id }
  const action = browserAction(item.tool ?? '')
  let args: Record<string, unknown> = {}
  try {
    args = item.arguments ? (JSON.parse(item.arguments) as Record<string, unknown>) : {}
  } catch {
    return send(client, key, { ...base, error: 'the arguments are not JSON' })
  }
  if (!action) return send(client, key, { ...base, error: `${item.tool} is not a tool this app runs` })
  if (!radarAllows(client, threadId, action)) {
    return send(client, key, { ...base, error: 'Radar scans may only read the X timeline and its photos.' })
  }
  if (stage === 'describe') {
    try {
      const said = await desktop.browser.describe(threadId, action, args)
      if ('refused' in said) return send(client, key, { ...base, error: said.refused })
      await client.call('clientTool/describe', { ...base, text: said.text, match: said.host })
    } catch (err) {
      // A description the server refuses is not said again; one lost with the
      // connection is, from the next connection's list.
      if (err instanceof RpcError) console.error('the server did not take the description', err)
      else taken.delete(key)
    }
    return
  }
  if (running().includes(key)) {
    return send(client, key, { ...base, error: 'the app quit while this ran; whether it was done is not known, so look at the page before doing it again' })
  }
  let result: ClientToolResultParams
  note(key, true)
  try {
    const files: BrowserFile[] = []
    for (const path of item.client?.files ?? []) files.push(await client.call('clientTool/readFile', { ...base, path }))
    const done = await desktop.browser.act(threadId, action, args, item.client?.match, files)
    if (done.ok) {
      const output = action === 'x_feed' ? radarFeed(client, threadId, item.turnId, done.text) : done.text
      result = carried({ ...base, output: fit(output), files: done.files })
    } else result = { ...base, error: done.refused }
  } catch (err) {
    result = { ...base, error: errorMessage(err) }
  }
  await send(client, key, result)
}

async function send(client: OllupiClient, key: string, result: ClientToolResultParams): Promise<void> {
  const to = client.isClosed ? current : client
  try {
    if (!to || to.isClosed) throw new ConnectionClosedError('not connected')
    await to.call('clientTool/result', result)
    unsent.delete(key)
    note(key, false)
  } catch (err) {
    // A result the server answered it will not take is not tried again, or
    // one oversized one would be sent on every connection for ever. Only a
    // connection that dropped leaves it to the next.
    if (err instanceof RpcError) {
      unsent.delete(key)
      note(key, false)
      if (!gone(err)) console.error('the server did not take a device result', err)
    } else unsent.set(key, result)
  }
}

/** The server has no such wait any more: answered, or past its deadline. */
function gone(err: unknown): boolean {
  return err instanceof RpcError && err.code === ErrorCode.noSuchRequest
}

export const deviceDomain: Domain = {
  bind: (client) => {
    current = client
    return client.on('item/changed', ({ threadId, item }: ItemChangedNotification) => take(client, threadId, item))
  },
  sync: async (client) => {
    if (!device) return
    for (const [key, result] of [...unsent]) await send(client, key, result)
    const { data } = await client.call('clientTool/list', {})
    for (const r of data ?? []) take(client, r.threadId, r.item)
  },
  closed: releaseConnection,
  disconnect: releaseConnection,
}

/** The connection's stages are not answered on it any more; a call in
 * flight finishes on its own and answers on the next connection. */
function releaseConnection(): void {
  current = undefined
  // Any other stage not answered is taken up again from the next
  // connection's list (a description is only said twice).
  for (const key of [...taken]) if (!unsent.has(key) && !running().includes(key)) taken.delete(key)
}
