import type { ItemRow } from '@ollupi/protocol'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  describe: vi.fn(),
  act: vi.fn(),
}))
vi.mock('../platform/desktop', () => ({ desktop: { browser: { describe: h.describe, act: h.act } } }))

/** The window's storage, as a map. */
const stored = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => void stored.set(k, v),
  clear: () => stored.clear(),
})

const { deviceDomain, setDevice } = await import('./device')

function item(over: Partial<ItemRow>): ItemRow {
  return { id: 'c1', turnId: 't1', seq: 1, updated: 1, type: 'toolCall', status: 'pending', tool: 'browser_click', server: 'browser', arguments: '{"ref":"e3"}', startedAt: '', ...over }
}

const asked = { deviceId: 'mac', deviceName: 'Mac', askedAt: '', deadline: '' }

/** A connection whose clientTool/list holds the items, recording each call. */
function connection(waiting: ItemRow[]) {
  const calls: [string, unknown][] = []
  const client = {
    isClosed: false,
    on: () => () => {},
    call: vi.fn(async (method: string, params: unknown) => {
      calls.push([method, params])
      if (method === 'clientTool/list') return { data: waiting.map((i) => ({ threadId: 'th', item: i })) }
      if (method === 'clientTool/readFile') return { name: 'a.png', mimeType: 'image/png', data: 'UE5H' }
      return {}
    }),
  }
  return { client, calls }
}

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

describe('the calls handed to this Mac', () => {
  beforeEach(() => {
    localStorage.clear()
    h.describe.mockReset()
    h.act.mockReset()
    setDevice('mac')
  })

  it('describes a call for the server to judge, and refuses one it cannot', async () => {
    h.describe.mockResolvedValueOnce({ host: 'shop.example', text: 'Click Buy on shop.example' }).mockResolvedValueOnce({ refused: 'no page is open' })
    const { client, calls } = connection([item({ client: { ...asked, stage: 'describe' } }), item({ id: 'c2', client: { ...asked, stage: 'describe' } })])
    deviceDomain.bind!(client as never)
    await deviceDomain.sync!(client as never)
    await settle()
    expect(h.describe).toHaveBeenCalledWith('th', 'click', { ref: 'e3' })
    expect(calls).toContainEqual(['clientTool/describe', { threadId: 'th', itemId: 'c1', text: 'Click Buy on shop.example', match: 'shop.example' }])
    expect(calls).toContainEqual(['clientTool/result', { threadId: 'th', itemId: 'c2', error: 'no page is open' }])
    deviceDomain.disconnect!()
  })

  it('runs a call with the files it names and the site it was judged by, once', async () => {
    h.act.mockResolvedValue({ ok: true, text: 'uploaded', files: [] })
    const upload = item({ id: 'c3', status: 'inProgress', tool: 'browser_upload', arguments: '{"files":["a.png"]}', client: { ...asked, stage: 'call', match: 'shop.example', files: ['a.png'] } })
    const elsewhere = item({ id: 'c4', status: 'inProgress', client: { ...asked, deviceId: 'other', stage: 'call' } })
    const { client, calls } = connection([upload, elsewhere])
    deviceDomain.bind!(client as never)
    await deviceDomain.sync!(client as never)
    await deviceDomain.sync!(client as never)
    await settle()
    expect(h.act).toHaveBeenCalledTimes(1)
    expect(h.act).toHaveBeenCalledWith('th', 'upload', { files: ['a.png'] }, 'shop.example', [{ name: 'a.png', mimeType: 'image/png', data: 'UE5H' }])
    expect(calls).toContainEqual(['clientTool/result', { threadId: 'th', itemId: 'c3', output: 'uploaded', files: [] }])
    expect(localStorage.getItem('ollupi.device.running')).toBe('[]')
    deviceDomain.disconnect!()
  })

  it('does not run again a call the app quit in the middle of', async () => {
    localStorage.setItem('ollupi.device.running', JSON.stringify(['th/c5/call']))
    const { client, calls } = connection([item({ id: 'c5', status: 'inProgress', client: { ...asked, stage: 'call', match: 'shop.example' } })])
    deviceDomain.bind!(client as never)
    await deviceDomain.sync!(client as never)
    await settle()
    expect(h.act).not.toHaveBeenCalled()
    expect(calls).toContainEqual(['clientTool/result', { threadId: 'th', itemId: 'c5', error: expect.stringContaining('whether it was done is not known') }])
    deviceDomain.disconnect!()
  })
})
