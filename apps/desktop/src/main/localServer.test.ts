import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Db } from './db'
import { ServerStore } from './backend/servers'
import { LocalServer } from './localServer'

/** A stand-in for `ollupi serve`: listens on the port it is given, and
 * records the arguments it was started with. */
const FAKE = `#!/bin/sh
echo "$*" >> "$(dirname "$0")/args"
port=""
while [ $# -gt 0 ]; do
  case "$1" in
    --listen) port=\${2#*:}; shift 2 ;;
    *) shift ;;
  esac
done
exec node -e "require('node:net').createServer((s) => s.end()).listen($port, '127.0.0.1')"
`

describe('LocalServer', () => {
  let dir: string
  let store: ServerStore
  let args: string
  let local: LocalServer

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'ollupi-local-'))
    store = new ServerStore(new Db(':memory:'))
    const binary = join(dir, 'ollupi')
    await writeFile(binary, FAKE)
    await chmod(binary, 0o755)
    args = join(dir, 'args')
    local = new LocalServer({ binary, home: join(dir, 'home'), logFile: join(dir, 'server.log'), servers: store })
  })
  afterEach(async () => {
    await local.stop()
    rm(dir, { recursive: true, force: true })
  })

  const started = async () => {
    try {
      return (await readFile(args, 'utf8')).split('\n').filter(Boolean)
    } catch {
      return []
    }
  }

  it('starts a fresh home as admin, on a free loopback port, as the server in use', async () => {
    await local.provide()
    const managed = await store.managed()
    expect(managed).toMatchObject({ active: true, token: expect.stringMatching(/^[0-9a-f]{64}\.admin$/) })
    expect(managed?.url).toMatch(/^ws:\/\/127\.0\.0\.1:\d+\/$/)
    expect(managed?.url).toBe(`ws://127.0.0.1:${new URL(managed!.url.replace('ws:', 'http:')).port}/`)
    expect(managed?.gatewayToken).toMatch(/^[0-9a-f]{64}$/)
    expect((await started())[0]).toContain(`--listen 127.0.0.1:${new URL(managed!.url.replace('ws:', 'http:')).port}`)
    expect((await started())[0]).not.toContain('--scratch')
    expect(local.running).toBe(true)
  })

  it('keeps a home the old bundled backend used: default profile, its scratch folder', async () => {
    await mkdir(join(dir, 'home', 'data'), { recursive: true })
    await writeFile(join(dir, 'home', 'data', 'ollupi.sqlite'), '')
    await local.provide()
    expect((await store.managed())?.token).toMatch(/^[0-9a-f]{64}\.default$/)
    expect((await started())[0]).toContain('--scratch scratch')
  })

  it('starts nothing for a server that is not the one in use', async () => {
    await store.save({ name: 'mac mini', url: 'ws://127.0.0.1:7777', token: 'abc.default', accessClientId: '', accessClientSecret: '' })
    await store.keepManaged('ws://127.0.0.1:1/', 'gw', 'op.admin')
    const other = (await store.read()).servers.find((s) => !s.managed)!
    await store.select(other.id)
    await local.ensure()
    expect(await started()).toEqual([])
    expect(local.running).toBe(false)
  })

  it('stops with SIGTERM, and starts again when asked', async () => {
    await local.provide()
    const first = await store.managed()
    await local.stop()
    expect(local.running).toBe(false)
    await local.provide()
    expect(local.running).toBe(true)
    expect(await started()).toHaveLength(2)
    // The row follows the port this run got, and keeps its tokens.
    expect((await store.read()).servers).toHaveLength(1)
    expect((await store.managed())?.gatewayToken).toBe(first?.gatewayToken)
  })
})
