// A Domain is one area of server state the renderer mirrors (threads,
// timelines, requests...). It owns its store and declares how it follows a
// connection; the session only runs these hooks.

import type { OllupiClient } from '@ollupi/client'

export interface Domain {
  /** Subscribes to the gateway events this domain mirrors; returns the
   * unsubscribe. Runs before sync, so nothing between is missed. */
  bind?(client: OllupiClient): () => void
  /** Loads this domain's state on a fresh connection. */
  sync?(client: OllupiClient): Promise<void>
  /** The connection ended and another may take its place: drop what cannot
   * outlive it. What can stays in its store, so the window keeps showing it
   * while it reconnects, and sync replaces it when the connection is back. */
  closed?(): void
  /** Another backend, or another profile on it: nothing of the last
   * connection stays. */
  disconnect?(): void
}
