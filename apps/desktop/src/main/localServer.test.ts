import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Db } from './db'
import { SandboxEndpoints } from './backend/sandboxEndpoints'
import { ServerStore } from './backend/servers'
import { LocalServer } from './localServer'

/** A stand-in for `ollupi serve`: listens on the port it is given, and
 * records the arguments it was started with. */
const FAKE = `#!/bin/sh
echo "$* $OLLUPI_MAC_SANDBOX_MODE $OLLUPI_MAC_SANDBOX_URL $OLLUPI_MAC_SANDBOX_EPHEMERAL $OLLUPI_MAC_SANDBOX_ROOT_PATH" >> "$(dirname "$0")/args"
port=""
while [ $# -gt 0 ]; do
  case "$1" in
    --listen) port=\${2#*:}; shift 2 ;;
    *) shift ;;
  esac
done
exec node -e '
const { OLLUPI_MAC_SANDBOX_URL, OLLUPI_MAC_SANDBOX_TOKEN } = process.env
fetch(OLLUPI_MAC_SANDBOX_URL + "/health", {
  headers: { Authorization: "Bearer " + OLLUPI_MAC_SANDBOX_TOKEN },
}).then(res => {
  if (!res.ok) process.exit(1)
  require("node:net").createServer(s => s.end()).listen(Number(process.argv[1]), "127.0.0.1")
})
' "$port"
`

const FAKE_RUNNER = `#!${process.execPath}
const fs = require('node:fs')
const config = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const { host, port } = config
fs.writeFileSync(process.argv[1] + '.config', JSON.stringify(config))
require('node:http').createServer((req, res) => {
  const ok = req.url === '/health' && /^[a-f0-9]{64}$/.test(process.env.OLLUPI_SANDBOX_TOKEN)
    && req.headers.authorization === 'Bearer ' + process.env.OLLUPI_SANDBOX_TOKEN
  res.writeHead(ok ? 200 : 401).end()
}).listen(port, host, () => console.log('Sandbox runner listening on %s:%s', host, port))
`

function freePort(): Promise<number> {
  const socket = createServer()
  return new Promise<number>((resolve, reject) => {
    socket.once('error', reject)
    socket.listen(0, '127.0.0.1', () => {
      const address = socket.address()
      socket.close(() => {
        if (address && typeof address !== 'string') resolve(address.port)
        else reject(new Error('no test port'))
      })
    })
  })
}

describe('LocalServer', () => {
  let dir: string
  let store: ServerStore
  let args: string
  let local: LocalServer
  let port: number
  let sandboxPort: number

  const makeLocal = (sandboxWorkspace?: string, userHome?: string) => new LocalServer({
    binary: join(dir, 'ollupi'), sandboxBinary: join(dir, 'sandbox'), home: join(dir, 'home'),
    logFile: join(dir, 'server.log'), servers: store, port, sandboxPort, sandboxWorkspace, userHome,
  })

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'ollupi-local-'))
    store = new ServerStore(new Db(':memory:'))
    const binary = join(dir, 'ollupi')
    await writeFile(binary, FAKE)
    await chmod(binary, 0o755)
    const sandboxBinary = join(dir, 'sandbox')
    await writeFile(sandboxBinary, FAKE_RUNNER, { mode: 0o755 })
    args = join(dir, 'args')
    port = await freePort()
    do { sandboxPort = await freePort() } while (port === sandboxPort)
    local = makeLocal()
  })

  it('sets the sandbox base directory independently of the Ollupi home', async () => {
    const workspace = join(dir, 'my-checkouts')
    local = makeLocal(workspace)
    await local.provide()
    expect(JSON.parse(await readFile(join(dir, 'sandbox.config'), 'utf8')).workspace).toBe(workspace)
    expect((await started())[0]).toContain(`--home ${join(dir, 'home')}`)
    expect((await started())[0]).toContain(await realpath(workspace))
  })
  it('persists the managed Mac connection and root together and applies them on startup', async () => {
    await mkdir(join(dir, 'selected'))
    const rootPath = await realpath(join(dir, 'selected'))
    let chosenPort: number
    do { chosenPort = await freePort() } while (chosenPort === port || chosenPort === sandboxPort)
    const url = `http://127.0.0.1:${chosenPort}`
    const saved = local.saveMacSandbox({ rootPath, url, token: '1'.repeat(64) })
    expect(saved).toEqual({ rootPath, url, hasToken: true, defaultRootPath: join(dir, 'home', 'users') })
    local = makeLocal()
    expect(local.macSandbox()).toEqual(saved)
    await local.provide()
    expect(JSON.parse(await readFile(join(dir, 'sandbox.config'), 'utf8'))).toMatchObject({ workspace: rootPath, port: chosenPort })
    expect((await started())[0]).toContain(`--home ${join(dir, 'home')}`)
  })

  it("keeps the sandbox base directory relative to the user's home", async () => {
    await mkdir(join(dir, 'mac-one', 'checkouts'), { recursive: true })
    const userHome = await realpath(join(dir, 'mac-one'))
    const rootPath = join(userHome, 'checkouts')
    local = makeLocal(undefined, userHome)
    const saved = local.saveMacSandbox({ url: `http://127.0.0.1:${sandboxPort}`, rootPath })
    expect(saved.rootPath).toBe(rootPath)
    const db = new DatabaseSync(join(dir, 'home', 'data', 'deployment.sqlite'))
    try {
      expect(db.prepare("SELECT root_path FROM sandbox_endpoints WHERE id = 'mac-managed'").get()?.root_path).toBe('~/checkouts')
    } finally {
      db.close()
    }
  })

  it('rewrites an absolute sandbox root an older version wrote', async () => {
    await mkdir(join(dir, 'mac-one', 'checkouts'), { recursive: true })
    const userHome = await realpath(join(dir, 'mac-one'))
    const rootPath = join(userHome, 'checkouts')
    new SandboxEndpoints(join(dir, 'home')).set('mac-managed', {
      driver: 'mac-workspace', url: `http://127.0.0.1:${sandboxPort}`, token: '1'.repeat(64), rootPath,
    })
    local = makeLocal(undefined, userHome)
    expect(local.macSandbox().rootPath).toBe(rootPath)
    const db = new DatabaseSync(join(dir, 'home', 'data', 'deployment.sqlite'))
    try {
      expect(db.prepare("SELECT root_path FROM sandbox_endpoints WHERE id = 'mac-managed'").get()?.root_path).toBe('~/checkouts')
    } finally {
      db.close()
    }
  })

  it('falls back to the default root when the saved one is not on this Mac', async () => {
    await mkdir(join(dir, 'mac-one', 'checkouts'), { recursive: true })
    const other = await realpath(join(dir, 'mac-one'))
    makeLocal(undefined, other).saveMacSandbox({ url: `http://127.0.0.1:${sandboxPort}`, rootPath: join(other, 'checkouts') })
    await mkdir(join(dir, 'mac-two'), { recursive: true })
    local = makeLocal(undefined, await realpath(join(dir, 'mac-two')))
    expect(local.macSandbox().rootPath).toBe(join(dir, 'home', 'users'))
    await local.provide()
    expect(JSON.parse(await readFile(join(dir, 'sandbox.config'), 'utf8')).workspace).toBe(join(dir, 'home', 'users'))
  })

  it('migrates old sandbox settings into the deployment database and keeps the original', async () => {
    const data = join(dir, 'home', 'data')
    await mkdir(data, { recursive: true })
    const settings = join(data, 'sandbox-settings.sqlite')
    await writeFile(settings, '', { mode: 0o600 })
    const legacy = new DatabaseSync(settings)
    try {
      legacy.exec(`CREATE TABLE sandbox_endpoints (id TEXT PRIMARY KEY, driver TEXT, url TEXT, token TEXT);
        INSERT INTO sandbox_endpoints VALUES ('mac', 'mac-workspace', 'https://mac-mini.example:59191', 'remote-token')`)
    } finally {
      legacy.close()
    }
    const before = await readFile(settings)
    const url = `http://127.0.0.1:${sandboxPort}`
    local.saveMacSandbox({ url, rootPath: '' })
    const db = new DatabaseSync(join(data, 'deployment.sqlite'))
    try {
      const row = db.prepare("SELECT url, token, root_path FROM sandbox_endpoints WHERE id = 'mac-managed'").get()
      expect(row).toMatchObject({ url, root_path: join(dir, 'home', 'users'), token: expect.stringMatching(/^[0-9a-f]{64}$/) })
      local.saveMacSandbox({ url, rootPath: '' })
      expect(db.prepare("SELECT token FROM sandbox_endpoints WHERE id = 'mac-managed'").get()?.token).toBe(row?.token)
      expect(db.prepare("SELECT token FROM sandbox_endpoints WHERE id = 'mac'").get()?.token).toBe('remote-token')
      expect(await readFile(settings)).toEqual(before)
    } finally {
      db.close()
    }
  })
  afterEach(async () => {
    await local.stop()
    await rm(dir, { recursive: true, force: true })
  })

  const started = async () => {
    try {
      return (await readFile(args, 'utf8')).split('\n').filter(Boolean)
    } catch {
      return []
    }
  }

  it('starts a fresh home as admin, on the fixed loopback port, as the server in use', async () => {
    await local.provide()
    const managed = await store.managed()
    expect(managed).toMatchObject({ active: true, token: expect.stringMatching(/^[0-9a-f]{64}\.admin$/) })
    expect(managed?.url).toBe(`ws://127.0.0.1:${port}/`)
    expect(managed?.gatewayToken).toMatch(/^[0-9a-f]{64}$/)
    expect((await started())[0]).toContain(`--listen 127.0.0.1:${port}`)
    expect((await started())[0]).toContain(`--default-sandbox mac workspace http://127.0.0.1:${sandboxPort} 1`)
    expect(JSON.parse(await readFile(join(dir, 'sandbox.config'), 'utf8'))).toEqual({
      host: '127.0.0.1',
      port: sandboxPort,
      workspace: join(dir, 'home', 'users'),
      denyRead: [join(dir, 'home', 'data')],
      manageWorkspaces: true,
      allowTerminal: true,
      allowHostAccess: true,
    })
    expect(local.running).toBe(true)
  })

  it('starts the admin profile even if an unused database is present in the home', async () => {
    await mkdir(join(dir, 'home', 'data'), { recursive: true })
    await writeFile(join(dir, 'home', 'data', 'ollupi.sqlite'), '')
    await local.provide()
    expect((await store.managed())?.token).toMatch(/^[0-9a-f]{64}\.admin$/)
    expect((await started())[0]).toContain('--default-sandbox mac')
    expect(await readFile(join(dir, 'home', 'data', 'ollupi.sqlite'), 'utf8')).toBe('')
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

  it('stops both local services when a remote server becomes active', async () => {
    await local.provide()
    await store.save({ name: 'NAS', url: 'wss://nas.example', token: 'abc.admin', accessClientId: '', accessClientSecret: '' })
    const other = (await store.read()).servers.find((s) => !s.managed)!
    await store.select(other.id)
    await local.ensure()
    expect(local.running).toBe(false)
    await expect(fetch(`http://127.0.0.1:${sandboxPort}/health`)).rejects.toThrow()
  })

  it('does not start Ollupi when the sandbox port is occupied', async () => {
    const collision = createServer()
    await new Promise<void>((resolve, reject) => {
      collision.once('error', reject)
      collision.listen(sandboxPort, '127.0.0.1', resolve)
    })
    try {
      await expect(local.provide()).rejects.toThrow(`127.0.0.1:${sandboxPort} is already in use`)
      expect(await started()).toEqual([])
      expect(await store.managed()).toBeUndefined()
    } finally {
      await new Promise<void>(resolve => { collision.close(() => resolve()) })
    }
  })

  it('stops with SIGTERM, and starts again when asked', async () => {
    await local.provide()
    const first = await store.managed()
    await local.stop()
    expect(local.running).toBe(false)
    await expect(fetch(`http://127.0.0.1:${sandboxPort}/health`)).rejects.toThrow()
    await local.provide()
    expect(local.running).toBe(true)
    expect(await started()).toHaveLength(2)
    // The port and Desktop connection tokens survive a restart.
    expect((await store.read()).servers).toHaveLength(1)
    expect((await store.managed())?.gatewayToken).toBe(first?.gatewayToken)
    expect((await store.managed())?.url).toBe(first?.url)
  })
})
