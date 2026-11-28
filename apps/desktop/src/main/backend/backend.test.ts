import { describe, expect, it } from 'vitest'
import type { BackendState } from '../../shared/ipc'
import { Backend } from './backend'
import type { ServerTarget } from './servers'

const server: ServerTarget = { url: 'wss://ollupi.example.com/', token: 'secret.home', access: undefined }

function backend(target: () => Promise<ServerTarget | undefined>, refused?: 'token') {
  const b = new Backend({ target, refusal: async () => refused })
  const states: BackendState['status'][] = []
  b.on('state', (s) => states.push(s.status))
  return { b, states }
}

describe('Backend', () => {
  it('hands out the server in use, with the profile its token names', async () => {
    const { b } = backend(async () => server)
    await b.start()
    expect(b.state).toEqual({ status: 'ready', url: 'wss://ollupi.example.com/', token: 'secret.home', profile: 'home' })
  })

  it('says when no server is in use', async () => {
    const { b, states } = backend(async () => undefined)
    await b.start()
    expect(states).toEqual(['starting', 'unset'])
  })

  it('fails on a server that refuses the connection, and on settings it cannot read', async () => {
    const refused = backend(async () => server, 'token')
    await refused.b.start()
    await refused.b.check()
    expect(refused.b.state).toEqual({ status: 'failed', failure: { kind: 'remote', refused: 'token', url: server.url } })
    const broken = backend(async () => {
      throw new Error('the row is broken')
    })
    await broken.b.start()
    expect(broken.b.state).toEqual({ status: 'failed', failure: { kind: 'reported', message: 'the row is broken' } })
  })

  it('reads the server in use again on a restart', async () => {
    let target: ServerTarget | undefined = server
    const { b } = backend(async () => target)
    await b.start()
    target = { ...server, token: 'secret.work' }
    await b.restart()
    expect(b.state).toMatchObject({ status: 'ready', profile: 'work' })
  })
})
