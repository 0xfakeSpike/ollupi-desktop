import { describe, expect, it, vi } from 'vitest'
import { ConnectionClosedError, OllupiClient, RequestTimeoutError, RpcError, type Transport, type TransportEvents } from './index'

/** The far side of an in-memory transport, playing the gateway. */
function gateway(onMessage: (m: any, reply: (m: object) => void) => void = () => {}) {
  let events: TransportEvents | undefined
  const sent: any[] = []
  const reply = (m: object) => events?.message(JSON.stringify({ jsonrpc: '2.0', ...m }))
  const transport: Transport = {
    send: (text) => {
      const m = JSON.parse(text)
      sent.push(m)
      if (m.method === 'initialize') reply({ id: m.id, result: { serverInfo: { name: 'ollupi', version: '1' }, protocolSha256: 'abc' } })
      else onMessage(m, reply)
    },
    close: () => events?.close('closed'),
    listen: (e) => (events = e),
  }
  return { transport, sent, reply, drop: (reason: string) => events?.close(reason) }
}

const info = { name: 'test', version: '0' }
const settle = () => new Promise((r) => setTimeout(r, 0))

describe('OllupiClient', () => {
  it('initializes, then sends the initialized notification', async () => {
    const gw = gateway()
    const client = await OllupiClient.over(gw.transport, { clientInfo: info })
    expect([client.serverInfo.name, client.protocolSha256]).toEqual(['ollupi', 'abc'])
    expect(gw.sent.map((m) => [m.method, 'id' in m])).toEqual([
      ['initialize', true],
      ['initialized', false],
    ])
  })

  it('shows every message to the inspector with its method', async () => {
    const seen: string[] = []
    const inspector = {
      sent: (kind: string, method: string) => seen.push(`sent ${kind} ${method}`),
      received: (kind: string, method: string) => seen.push(`received ${kind} ${method}`),
    }
    const gw = gateway((m, reply) => reply({ id: m.id, result: { data: [] } }))
    const client = await OllupiClient.over(gw.transport, { clientInfo: info }, inspector)
    client.handle('item/toolCall/requestApproval', async () => ({ decision: 'decline' }))
    await client.call('tool/list', {})
    gw.reply({ method: 'thread/status/changed', params: { threadId: 't', status: 'idle' } })
    gw.reply({ id: 9, method: 'item/toolCall/requestApproval', params: {} })
    await settle()
    expect(seen).toEqual([
      'sent params initialize',
      'received result initialize',
      'sent notification initialized',
      'sent params tool/list',
      'received result tool/list',
      'received notification thread/status/changed',
      'received request item/toolCall/requestApproval',
      'sent response item/toolCall/requestApproval',
    ])
  })

  it('maps error responses to RpcError with the code', async () => {
    const gw = gateway((m, reply) => reply({ id: m.id, error: { code: -32004, message: 'not found' } }))
    const client = await OllupiClient.over(gw.transport, { clientInfo: info })
    const err = await client.call('thread/read', { threadId: 'x' }).catch((e) => e)
    expect(err).toBeInstanceOf(RpcError)
    expect(err.code).toBe(-32004)
  })

  it('delivers notifications until unsubscribed', async () => {
    const gw = gateway()
    const client = await OllupiClient.over(gw.transport, { clientInfo: info })
    const seen: string[] = []
    const off = client.on('item/delta', (p) => seen.push(p.delta))
    const delta = (d: string) => ({ method: 'item/delta', params: { threadId: 't', turnId: 'u', itemId: 'i', type: 'agentMessage', delta: d, offset: 0 } })
    gw.reply(delta('he'))
    off()
    gw.reply(delta('llo'))
    expect(seen).toEqual(['he'])
  })

  it('gives a read the changes that came on its way and are newer than it', async () => {
    const todo = (id: number, seq: number) => ({ method: 'todo/changed', params: { todo: { id, title: `t${id}` }, seq } })
    const gw = gateway((m, reply) => {
      reply(todo(1, 4))
      reply(todo(2, 6))
      reply({ method: 'item/delta', params: { threadId: 't', turnId: 'u', itemId: 'i', type: 'agentMessage', delta: 'x', offset: 0 } })
      reply({ id: m.id, result: { data: [], seq: 5 } })
      setTimeout(() => reply(todo(3, 7)), 0)
    })
    const client = await OllupiClient.over(gw.transport, { clientInfo: info })
    const { result, newer } = await client.snapshot('todo/list', {}, ['todo/changed'])
    await settle()
    expect(result.seq).toBe(5)
    expect(newer.map((e) => [e.method, e.params.todo.id])).toEqual([['todo/changed', 2]])
  })

  it('stops waiting for a call that does not answer in time', async () => {
    const gw = gateway((m, reply) => {
      if (m.method === 'model/list') return
      reply({ id: m.id, result: { data: [] } })
    })
    const client = await OllupiClient.over(gw.transport, { clientInfo: info })

    const asked = gw.sent.length
    const err = await client.call('model/list', {}, 10).catch((e) => e)
    expect(err).toBeInstanceOf(RequestTimeoutError)
    // The connection goes on; an answer that comes later finds nobody waiting.
    gw.reply({ id: gw.sent[asked]!.id, result: { data: [], default: '' } })
    await expect(client.call('tool/list', {})).resolves.toEqual({ data: [] })
  })

  it('answers a server request with the handler result under its id', async () => {
    const gw = gateway()
    const client = await OllupiClient.over(gw.transport, { clientInfo: info })
    client.handle('item/toolCall/requestApproval', async () => ({ decision: 'accept' }))
    gw.reply({ id: 'srv-7', method: 'item/toolCall/requestApproval', params: {} })
    await settle()
    expect(gw.sent.at(-1)).toEqual({ jsonrpc: '2.0', id: 'srv-7', result: { decision: 'accept' } })
  })

  it('refuses server requests nobody handles', async () => {
    const gw = gateway()
    await OllupiClient.over(gw.transport, { clientInfo: info })
    gw.reply({ id: 3, method: 'item/tool/requestUserInput', params: {} })
    await settle()
    expect(gw.sent.at(-1).error.code).toBe(-32601)
  })

  it('rejects calls in flight when the connection drops', async () => {
    const gw = gateway()
    const client = await OllupiClient.over(gw.transport, { clientInfo: info })
    const reasons: string[] = []
    client.onClose((r) => reasons.push(r))
    const pending = client.call('model/list', {})
    gw.drop('gone')
    await expect(pending).rejects.toBeInstanceOf(ConnectionClosedError)
    expect(reasons).toEqual(['gone'])
    await expect(client.call('tool/list', {})).rejects.toBeInstanceOf(ConnectionClosedError)
  })
})

it('bounds unanswered interrupts and clears timers after synchronous send failures', async () => {
  vi.useFakeTimers()
  try {
    const gw = gateway()
    const client = await OllupiClient.over(gw.transport, { clientInfo: info })
    const pending = client.call('turn/interrupt', { threadId: 't', turnId: 'a' })
    const rejected = expect(pending).rejects.toBeInstanceOf(RequestTimeoutError)
    await vi.advanceTimersByTimeAsync(15_000)
    await rejected
    gw.transport.send = () => { throw new Error('cannot write') }
    await expect(client.call('tool/list', {})).rejects.toThrow('cannot write')
    expect(vi.getTimerCount()).toBe(0)
    client.close()
  } finally {
    vi.useRealTimers()
  }
})
