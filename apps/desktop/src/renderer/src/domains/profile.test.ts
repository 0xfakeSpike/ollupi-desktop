import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  select: vi.fn(async () => {}),
  context: vi.fn(),
  call: vi.fn(async () => ({})),
  backend: { status: 'ready', url: 'ws://127.0.0.1:1/', token: 's.new', profile: 'new', version: '' },
}))

vi.hoisted(() => {
  vi.stubGlobal('window', {})
  vi.stubGlobal('location', { search: '' })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})

vi.mock('../platform/desktop', () => ({
  desktop: {
    profile: { select: h.select },
    presence: { context: h.context },
  },
}))
vi.mock('../gateway/connection', () => ({ useConnection: { getState: () => ({ backend: h.backend }) }, gateway: () => ({ call: h.call }) }))

import { RpcError } from '@ollupi/client'
import { ErrorCode } from '@ollupi/protocol'
import { deleteProfile, profileDomain, useProfile } from './profile'

function client(list: () => Promise<unknown>) {
  return {
    snapshot: async () => ({ result: await list(), newer: [] }),
    call: async () => ({ user: { id: 'new', name: 'Me' } }),
  } as never
}

describe('profiles', () => {
  beforeEach(() => {
    useProfile.setState({ list: [], current: 'old', operator: false })
  })

  it('acts as the profile the backend names, and lists every one for the operator', async () => {
    await profileDomain.sync?.(client(async () => ({ data: [{ id: 'work', name: 'Work' }, { id: 'new', name: '' }], seq: 3 })))
    expect(useProfile.getState()).toMatchObject({ current: 'new', operator: true, list: [{ id: 'new', name: '' }, { id: 'work', name: 'Work' }] })
  })

  it('knows only its own profile on a connection that is not the operator’s', async () => {
    await profileDomain.sync?.(client(async () => Promise.reject(new RpcError(ErrorCode.forbidden, 'forbidden'))))
    expect(useProfile.getState()).toMatchObject({ current: 'new', operator: false, list: [{ id: 'new', name: 'Me' }] })
  })

  it('drops a profile from the list once the server has deleted it', async () => {
    useProfile.setState({ list: [{ id: 'new', name: '' }, { id: 'work', name: 'Work' }], current: 'new' })
    await deleteProfile({ id: 'work', name: 'Work' })
    expect(h.call).toHaveBeenCalledWith('user/delete', { id: 'work' })
    expect(useProfile.getState().list).toEqual([{ id: 'new', name: '' }])
  })
})
