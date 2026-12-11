import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  connect: vi.fn(),
  shellSync: vi.fn(),
  restSync: vi.fn(),
  check: vi.fn(async () => {}),
  closed: vi.fn(),
  disconnect: vi.fn(),
  onState: undefined as ((state: unknown) => void) | undefined,
  ready: { status: 'ready', url: 'ws://127.0.0.1:1/', token: 't.p', profile: 'p' },
}))

vi.mock('@ollupi/client', () => ({ OllupiClient: { connect: h.connect }, errorMessage: String }))
vi.mock('../platform/desktop', () => ({
  desktop: {
    info: async () => ({ device: { id: 'mac', name: 'Mac' } }),
    backend: {
      onState: (listener: (state: unknown) => void) => (h.onState = listener),
      state: async () => h.ready,
      check: h.check,
    },
  },
}))
vi.mock('./contract', () => ({ contractInspector: () => undefined }))
vi.mock('../domains/conversation', () => ({ conversationDomain: { sync: h.restSync, closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/cron', () => ({ cronDomain: { closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/models', () => ({ modelsDomain: { closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/catalog', () => ({ catalogDomain: { closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/notices', () => ({ noticesDomain: {}, notify: () => 0 }))
vi.mock('../domains/notifications', () => ({ notificationsDomain: { closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/requests', () => ({ requestsDomain: { closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/settings', () => ({ settingsDomain: { closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/profile', () => ({ profileDomain: { closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/skills', () => ({ skillsDomain: { closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/threads', () => ({ threadsDomain: { sync: h.shellSync, closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/environments', () => ({ environmentsDomain: { closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/workspaces', () => ({ workspacesDomain: { closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/todos', () => ({ todosDomain: { closed: h.closed, disconnect: h.disconnect } }))
vi.mock('../domains/device', () => ({ deviceDomain: { closed: h.closed, disconnect: h.disconnect }, setDevice: () => {} }))

function fakeClient() {
  const closes: ((reason: string) => void)[] = []
  const client = {
    isClosed: false,
    protocolSha256: '',
    onClose: (listener: (reason: string) => void) => closes.push(listener),
    close: () => {
      if (client.isClosed) return
      client.isClosed = true
      closes.forEach((c) => c('closed'))
    },
  }
  return client
}

describe('session', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.resetModules()
    h.connect.mockReset()
    h.shellSync.mockReset()
    h.restSync.mockReset()
    h.closed.mockReset()
    h.disconnect.mockReset()
    h.check.mockReset()
    h.check.mockResolvedValue(undefined)
    h.restSync.mockResolvedValue(undefined)
  })

  it('keeps to one connect loop when the connection closes during a sync', async () => {
    const first = fakeClient()
    h.connect.mockResolvedValueOnce(first).mockImplementation(async () => fakeClient())
    h.shellSync.mockImplementationOnce(async () => {
      first.close()
      throw new Error('connection closed')
    })
    const { startSession } = await import('./session')

    await startSession()
    await vi.advanceTimersByTimeAsync(10_000)

    expect(h.connect).toHaveBeenCalledTimes(2)
    // The failed sync asks the main process why, as a refused remote would
    // only say so there.
    expect(h.check).toHaveBeenCalledTimes(1)
  })

  it('shows the shell before the rest of the data is read', async () => {
    h.connect.mockResolvedValue(fakeClient())
    const { useConnection } = await import('./connection')
    let syncedWhenRestRead: boolean | undefined
    h.restSync.mockImplementation(() => {
      syncedWhenRestRead = useConnection.getState().synced
      return Promise.resolve()
    })
    const { startSession } = await import('./session')

    await startSession()
    await vi.advanceTimersByTimeAsync(0)

    expect(syncedWhenRestRead).toBe(true)
    expect(useConnection.getState().gateway).toBe('connected')
  })

  it('keeps what it has when the socket drops, and clears it for another server', async () => {
    const client = fakeClient()
    h.connect.mockResolvedValueOnce(client).mockImplementation(async () => fakeClient())
    const { startSession } = await import('./session')
    const { useConnection } = await import('./connection')

    await startSession()
    await vi.advanceTimersByTimeAsync(0)
    expect(useConnection.getState().synced).toBe(true)
    // The first sync clears stores that were empty anyway; from here on, a
    // dropped socket must not clear them.
    h.disconnect.mockClear()

    // A dropped socket: the domains keep what they show until the next sync.
    client.close()
    await vi.advanceTimersByTimeAsync(0)
    expect(h.closed).toHaveBeenCalled()
    expect(h.disconnect).not.toHaveBeenCalled()
    expect(useConnection.getState().synced).toBe(true)

    // Another server: nothing of the last one stays, and the shell waits
    // for that server's first sync.
    h.disconnect.mockClear()
    h.onState?.({ status: 'ready', url: 'ws://127.0.0.1:2/', token: 't.q', profile: 'q' })
    expect(h.disconnect).toHaveBeenCalled()
    expect(useConnection.getState().synced).toBe(false)
    await vi.advanceTimersByTimeAsync(0)
  })

  it('keeps the window through a restart of the same server', async () => {
    h.connect.mockImplementation(async () => fakeClient())
    const { startSession } = await import('./session')
    const { useConnection } = await import('./connection')

    await startSession()
    await vi.advanceTimersByTimeAsync(0)
    expect(useConnection.getState().synced).toBe(true)
    h.disconnect.mockClear()

    // Settings restart the backend: ready, then stopped and starting, then
    // the same server again. The window keeps what it shows throughout.
    h.onState?.({ status: 'stopped' })
    h.onState?.({ status: 'starting' })
    expect(useConnection.getState().synced).toBe(true)
    h.onState?.({ ...h.ready, status: 'ready' })
    await vi.advanceTimersByTimeAsync(0)

    expect(h.disconnect).not.toHaveBeenCalled()
    expect(useConnection.getState().synced).toBe(true)
    expect(useConnection.getState().gateway).toBe('connected')
  })
})
