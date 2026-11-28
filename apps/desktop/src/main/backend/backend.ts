// Backend is the ollupi server the window connects to, as the main process
// hands it out: the address and token of the one in use among the servers
// the person registered. The app runs no server itself; `ollupi serve` on
// this Mac is registered as any other. A start reads the server in use; a
// refusal there, which a WebSocket only reports as 1006, is asked about
// with plain HTTP and becomes the failed state.

import { EventEmitter } from 'node:events'
import type { BackendFailure, BackendState, RemoteRefusal } from '../../shared/ipc'
import type { ServerTarget } from './servers'

export interface BackendOptions {
  /** The server in use, read at every start; undefined when none is. */
  target(): Promise<ServerTarget | undefined>
  /** Who refused a connection to the server, if anyone did. */
  refusal(target: ServerTarget): Promise<RemoteRefusal | undefined>
}

export class Backend extends EventEmitter<{ state: [BackendState] }> {
  private current: BackendState = { status: 'stopped' }
  private target: ServerTarget | undefined
  private starting: Promise<void> | undefined
  private checking: Promise<void> | undefined

  constructor(private readonly opts: BackendOptions) {
    super()
  }

  get state(): BackendState {
    return this.current
  }

  /** One at a time, so two reads of the store never race to set the state. */
  start(): Promise<void> {
    this.starting ??= this.launch().finally(() => {
      this.starting = undefined
    })
    return this.starting
  }

  private async launch(): Promise<void> {
    if (this.target) return
    this.set({ status: 'starting' })
    let target: ServerTarget | undefined
    try {
      target = await this.opts.target()
    } catch (err) {
      // A saved server this Mac cannot read is said as it is.
      this.fail({ kind: 'reported', message: err instanceof Error ? err.message : String(err) })
      return
    }
    if (!target) return this.set({ status: 'unset' })
    this.target = target
    // A server's token names its profile, as whoever runs it gave it, or
    // the one the person switched to.
    this.set({ status: 'ready', url: target.url, token: target.token, profile: target.token.slice(target.token.indexOf('.') + 1) })
  }

  /** After a connection to the server failed: a refusal there is no reason
   * to keep trying, so it ends in the failed state. One check at a time. */
  check(): Promise<void> {
    this.checking ??= this.askServer().finally(() => {
      this.checking = undefined
    })
    return this.checking
  }

  private async askServer(): Promise<void> {
    const target = this.target
    if (!target || this.current.status !== 'ready') return
    const refused = await this.opts.refusal(target)
    if (refused && this.target === target && this.current.status === 'ready') this.fail({ kind: 'remote', refused, url: target.url })
  }

  /** Lets the server go; the next start reads the one in use again. */
  stop(): void {
    this.target = undefined
    this.set({ status: 'stopped' })
  }

  async restart(): Promise<void> {
    this.stop()
    await this.start()
  }

  private fail(failure: BackendFailure): void {
    this.target = undefined
    this.set({ status: 'failed', failure })
  }

  private set(state: BackendState): void {
    this.current = state
    this.emit('state', state)
  }
}
