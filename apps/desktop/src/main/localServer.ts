// Desktop starts a macOS sandbox runner first, then hands its loopback
// address and token to ollupi serve. The window connects only to Ollupi.

import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createWriteStream, existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createServer, connect } from 'node:net'
import { dirname, join } from 'node:path'
import type { ManagedServer, ServerStore } from './backend/servers'

export interface LocalServerOptions {
  /** The ollupi binary the app ships. */
  binary: string
  /** Its home: the store, the profiles, the files they work in. */
  home: string
  logFile: string
  servers: ServerStore
  sandboxBinary: string
  port?: number
  sandboxPort?: number
}

export const LOCAL_ENGINE_PORT = 59188
export const LOCAL_SANDBOX_PORT = 59191

/** How long a start may take before the server is said not to have come up. */
const READY_MS = 20_000
/** Starts that failed on their own, before the app stops trying. */
const RESTARTS = 3

export class LocalServer {
  private child?: ChildProcess
  private runner?: ChildProcess
  private runnerStopping?: Promise<void>
  private starting?: Promise<number>
  private providing?: Promise<void>
  private port?: number
  private stopping = false
  private restarts = 0

  constructor(private readonly opts: LocalServerOptions) {}

  get running(): boolean {
    return this.child !== undefined
  }

  /** Starts the app's own server when it is the one in use; a server someone
   * else runs is left to them. Read at every start and check of the
   * connection, so one that died is made good on the next attempt. */
  async ensure(): Promise<void> {
    const managed = await this.opts.servers.managed()
    if (!managed?.active) {
      if (this.child || this.starting) await this.stop()
      return
    }
    if (!this.starting && this.child && this.runner && this.port) {
      const url = `ws://127.0.0.1:${this.port}/`
      if (managed.url !== url) await this.opts.servers.keepManaged(url, managed.gatewayToken, managed.token)
      return
    }
    const operator = managed.token.slice(0, managed.token.indexOf('.'))
    const port = await this.launch(managed.gatewayToken, operator)
    await this.opts.servers.keepManaged(`ws://127.0.0.1:${port}/`, managed.gatewayToken, managed.token)
  }

  /** The first run, and the button that starts it: makes the tokens, starts
   * the server and keeps it as the one in use. */
  provide(): Promise<void> {
    this.providing ??= this.provideOnce().finally(() => { this.providing = undefined })
    return this.providing
  }

  private async provideOnce(): Promise<void> {
    const managed = await this.opts.servers.managed()
    if (managed) {
      if (!managed.active) await this.opts.servers.select(managed.id)
      return this.ensure()
    }
    const gatewayToken = randomBytes(32).toString('hex')
    const operatorToken = randomBytes(32).toString('hex')
    // A home the app's old bundled backend used already holds its first
    // profile, named `default`; a fresh one is made as `admin`.
    const profile = this.oldHome() ? 'default' : 'admin'
    const port = await this.launch(gatewayToken, operatorToken)
    await this.opts.servers.keepManaged(`ws://127.0.0.1:${port}/`, gatewayToken, `${operatorToken}.${profile}`)
  }

  /** SIGTERM, then SIGKILL: the server finishes its writes. */
  async stop(): Promise<void> {
    this.stopping = true
    const child = this.child
    this.child = undefined
    this.port = undefined
    try {
      if (child) await terminate(child)
    } finally {
      await this.stopRunner()
      await this.starting?.catch(() => undefined)
    }
  }

  /** Whether the home was made by the backend the app used to bundle: it has
   * a first profile of its own, and its first environment a folder at the
   * home's root. */
  private oldHome(): boolean {
    return existsSync(join(this.opts.home, 'data', 'ollupi.sqlite'))
  }

  private launch(gatewayToken: string, operatorToken: string): Promise<number> {
    this.starting ??= this.startPair(gatewayToken, operatorToken).finally(() => { this.starting = undefined })
    return this.starting
  }

  private async startPair(gatewayToken: string, operatorToken: string): Promise<number> {
    const port = this.opts.port ?? LOCAL_ENGINE_PORT
    const sandboxPort = this.opts.sandboxPort ?? LOCAL_SANDBOX_PORT
    if ([port, sandboxPort].some(p => !Number.isInteger(p) || p < 1024 || p > 65535) || port === sandboxPort) {
      throw new Error('local runtime and sandbox require distinct ports between 1024 and 65535')
    }
    this.stopping = false
    await requireFreePort(port)
    mkdirSync(this.opts.home, { recursive: true })
    mkdirSync(dirname(this.opts.logFile), { recursive: true })
    const log = createWriteStream(this.opts.logFile, { flags: 'a' })
    log.write(`\n--- ${new Date().toISOString()} ollupi serve on 127.0.0.1:${port}\n`)
    const args = ['serve', '--home', this.opts.home, '--listen', `127.0.0.1:${port}`, '--allow-origin', 'ollupi', '--default-sandbox', 'mac']
    let sandboxEnv: Record<string, string>
    try {
      sandboxEnv = await this.startRunner(sandboxPort, log)
      if (this.stopping) throw new Error('local startup cancelled')
    } catch (err) {
      await this.stopRunner()
      log.end()
      throw err
    }
    const child = spawn(this.opts.binary, args, {
      env: { ...process.env, ...sandboxEnv, OLLUPI_GATEWAY_TOKEN: gatewayToken, OLLUPI_OPERATOR_TOKEN: operatorToken },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    child.stdout?.pipe(log, { end: false })
    child.stderr?.pipe(log, { end: false })
    this.child = child
    this.port = port
    child.once('close', (code, signal) => {
      log.write(`--- stopped (${signal ?? code})\n`)
      log.end()
      if (this.child !== child) return
      this.child = undefined
      this.port = undefined
      void this.stopRunner().catch(console.error)
      if (this.stopping) return
      // It died with the app still running: one more try, soon, a few times.
      this.restarts++
      if (this.restarts <= RESTARTS) {
        setTimeout(() => {
          if (!this.stopping) void this.ensure().catch((err: unknown) => console.error('the server did not come back', err))
        }, 1000 * this.restarts)
      }
    })
    try {
      await waitForPort(port, child)
    } catch (err) {
      this.child = undefined
      this.port = undefined
      await terminate(child)
      await this.stopRunner()
      throw err
    }
    this.restarts = 0
    return port
  }

  private async startRunner(port: number, log: ReturnType<typeof createWriteStream>): Promise<Record<string, string>> {
    await this.runnerStopping
    await requireFreePort(port)
    const data = join(this.opts.home, 'data')
    const workspace = join(this.opts.home, 'sandbox-workspace')
    mkdirSync(workspace, { recursive: true, mode: 0o700 })
    const temp = mkdtempSync(join(tmpdir(), 'ollupi-runner-'))
    const config = join(temp, 'runner.json')
    const token = randomBytes(32).toString('hex')
    try {
      writeFileSync(config, JSON.stringify({ workspace, host: '127.0.0.1', port, denyRead: [data] }), { mode: 0o600 })
      const child = spawn(this.opts.sandboxBinary, [config], {
        env: { HOME: process.env.HOME, PATH: '/usr/bin:/bin:/usr/sbin:/sbin', OLLUPI_SANDBOX_TOKEN: token },
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      this.runner = child
      child.stderr?.pipe(log, { end: false })
      await waitForRunner(child, port)
      child.once('exit', () => {
        if (this.runner === child && !this.stopping) this.child?.kill('SIGTERM')
      })
      const url = `http://127.0.0.1:${port}`
      const response = await fetch(url + '/health', {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(3000),
      })
      if (!response.ok) throw new Error('local sandbox refused its health check')
      await response.text()
      if (child.exitCode !== null || child.signalCode !== null) throw new Error('local sandbox stopped during startup')
      return { OLLUPI_MAC_SANDBOX_URL: url, OLLUPI_MAC_SANDBOX_TOKEN: token }
    } finally {
      rmSync(temp, { recursive: true, force: true })
    }
  }

  private async stopRunner(): Promise<void> {
    if (this.runnerStopping) return this.runnerStopping
    const runner = this.runner
    this.runner = undefined
    if (runner) {
      this.runnerStopping = terminate(runner).finally(() => { this.runnerStopping = undefined })
      await this.runnerStopping
    }
  }
}

function terminate(child: ChildProcess): Promise<void> {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return Promise.resolve()
  return new Promise(resolve => {
    const timer = setTimeout(() => child.kill('SIGKILL'), 5000)
    child.once('exit', () => { clearTimeout(timer); resolve() })
    child.kill('SIGTERM')
  })
}

function waitForRunner(child: ChildProcess, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    let output = ''
    const timer = setTimeout(() => reject(new Error('local sandbox startup timed out')), READY_MS)
    child.once('error', err => { clearTimeout(timer); reject(err) })
    child.once('exit', () => { clearTimeout(timer); reject(new Error('local sandbox stopped during startup')) })
    child.stdout?.on('data', (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-1024)
      if (output.includes(`Sandbox runner listening on 127.0.0.1:${port}\n`)) {
        clearTimeout(timer)
        resolve()
      }
    })
  })
}

/** Check that readiness cannot be mistaken for an existing listener. */
function requireFreePort(port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', (error: NodeJS.ErrnoException) => {
      reject(error.code === 'EADDRINUSE' ? new Error(`127.0.0.1:${port} is already in use`) : error)
    })
    server.listen(port, '127.0.0.1', () => server.close(error => error ? reject(error) : resolve()))
  })
}

/** Resolves once the server answers on its port, before it can be connected
 * to; rejects when it stopped or took too long. */
function waitForPort(port: number, child: ChildProcess): Promise<void> {
  const started = Date.now()
  return new Promise((resolve, reject) => {
    child.once('error', reject)
    const attempt = (): void => {
      if (child.exitCode !== null || child.signalCode !== null) return reject(new Error(`the server stopped as it started (${child.exitCode ?? child.signalCode})`))
      if (Date.now() - started > READY_MS) return reject(new Error('the server did not answer on its port'))
      const socket = connect({ host: '127.0.0.1', port })
      socket.once('connect', () => {
        socket.destroy()
        resolve()
      })
      socket.once('error', () => {
        socket.destroy()
        setTimeout(attempt, 100)
      })
    }
    attempt()
  })
}
