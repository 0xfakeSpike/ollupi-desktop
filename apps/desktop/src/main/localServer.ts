// The ollupi server this app runs itself, for the Mac it is installed on:
// the same `ollupi serve` anyone can run, started with the app on a free
// loopback port, with two tokens the app makes and keeps in its database.
// The app connects to it as to any other server, so nothing about a
// connection or the protocol changes: starting it is the only thing the app
// adds.

import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync } from 'node:fs'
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
}

/** How long a start may take before the server is said not to have come up. */
const READY_MS = 20_000
/** Starts that failed on their own, before the app stops trying. */
const RESTARTS = 3

export class LocalServer {
  private child?: ChildProcess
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
    if (!managed?.active) return
    if (this.child && this.port) {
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
  async provide(): Promise<void> {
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
    if (!child || child.exitCode !== null) return
    child.kill('SIGTERM')
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
        resolve()
      }, 5000)
      child.once('exit', () => {
        clearTimeout(timer)
        resolve()
      })
    })
  }

  /** On the way out: no waiting, the server takes SIGTERM as its own. */
  stopNow(): void {
    this.stopping = true
    this.child?.kill('SIGTERM')
    this.child = undefined
    this.port = undefined
  }

  /** Whether the home was made by the backend the app used to bundle: it has
   * a first profile of its own, and its first environment a folder at the
   * home's root. */
  private oldHome(): boolean {
    return existsSync(join(this.opts.home, 'data', 'ollupi.sqlite'))
  }

  private async launch(gatewayToken: string, operatorToken: string): Promise<number> {
    const port = await freePort()
    mkdirSync(this.opts.home, { recursive: true })
    mkdirSync(dirname(this.opts.logFile), { recursive: true })
    const log = createWriteStream(this.opts.logFile, { flags: 'a' })
    log.write(`\n--- ${new Date().toISOString()} ollupi serve on 127.0.0.1:${port}\n`)
    const args = ['serve', '--home', this.opts.home, '--listen', `127.0.0.1:${port}`, '--allow-origin', 'ollupi']
    if (this.oldHome()) args.push('--scratch', 'scratch')
    const child = spawn(this.opts.binary, args, {
      env: { ...process.env, OLLUPI_GATEWAY_TOKEN: gatewayToken, OLLUPI_OPERATOR_TOKEN: operatorToken },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    child.stdout?.pipe(log)
    child.stderr?.pipe(log)
    this.child = child
    this.port = port
    this.stopping = false
    child.once('exit', (code, signal) => {
      if (this.child !== child) return
      this.child = undefined
      this.port = undefined
      log.write(`--- stopped (${signal ?? code})\n`)
      if (this.stopping) return
      // It died with the app still running: one more try, soon, a few times.
      this.restarts++
      if (this.restarts <= RESTARTS) {
        setTimeout(() => void this.ensure().catch((err: unknown) => console.error('the server did not come back', err)), 1000 * this.restarts)
      }
    })
    try {
      await waitForPort(port, child)
    } catch (err) {
      this.child = undefined
      this.port = undefined
      child.kill('SIGTERM')
      throw err
    }
    this.restarts = 0
    return port
  }
}

/** A port free on this Mac's loopback, given when the server is started. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => (port ? resolve(port) : reject(new Error('no free port on this Mac'))))
    })
  })
}

/** Resolves once the server answers on its port, before it can be connected
 * to; rejects when it stopped or took too long. */
function waitForPort(port: number, child: ChildProcess): Promise<void> {
  const started = Date.now()
  return new Promise((resolve, reject) => {
    const attempt = (): void => {
      if (child.exitCode !== null) return reject(new Error(`the server stopped as it started (exit ${child.exitCode})`))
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
