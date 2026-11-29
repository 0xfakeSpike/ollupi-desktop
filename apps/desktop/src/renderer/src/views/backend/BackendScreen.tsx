// Shown until the window is connected and the first sync is done: reading
// the server settings, connecting, no server yet, or a failure and what to
// do about it.

import { errorMessage } from '@ollupi/client'
import { Button, Callout, Loader } from '@ollupi/ui'
import { Globe, Laptop, RotateCw, Server, TriangleAlert } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { BackendFailure } from '../../../../shared/ipc'
import { useConnection } from '../../gateway/connection'
import { useT, type Messages } from '../../i18n'
import { desktop } from '../../platform/desktop'
import { ServersDialog } from '../settings/ServersSection'

export function BackendScreen() {
  const backend = useConnection((s) => s.backend)
  const gateway = useConnection((s) => s.gateway)
  const lastError = useConnection((s) => s.lastError)
  const m = useT().shell.backend

  if (backend.status === 'failed') {
    return (
      <Shell>
        <Failure failure={backend.failure} />
      </Shell>
    )
  }
  if (backend.status === 'unset') {
    return (
      <Shell>
        <div className="flex w-full max-w-xl flex-col gap-4">
          <div className="flex items-center gap-2">
            <Server size={20} className="text-fg-muted" />
            <h1 className="text-display text-fg">{m.unset}</h1>
          </div>
          <p className="text-ui text-fg-muted">{m.unsetHint}</p>
          <StartHere />
          <div>
            <ConnectionSettings />
          </div>
        </div>
      </Shell>
    )
  }
  const label =
    backend.status === 'starting' ? m.starting : backend.status === 'stopped' ? m.stopped : gateway === 'reconnecting' ? m.reconnecting : m.connecting
  return (
    <Shell>
      <div className="flex flex-col items-center gap-3 text-ui text-fg-muted">
        <Loader label={label} />
        {gateway === 'reconnecting' && lastError && <div className="text-small text-fg-subtle">{lastError}</div>}
        {/* The settings are out of reach until the first sync, so a server
            that cannot be reached is changed from here. */}
        {backend.status === 'ready' && <ConnectionSettings />}
      </div>
    </Shell>
  )
}

/** The server this app runs itself, on the Mac it is installed on. */
function StartHere() {
  const m = useT().shell.backend
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const start = async (): Promise<void> => {
    setBusy(true)
    setError(undefined)
    try {
      await desktop.local.start()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" variant="primary" icon={<Laptop size={16} />} loading={busy} onClick={() => void start()}>
        {m.startHere}
      </Button>
      {error && <p className="text-small text-warning">{error}</p>}
    </div>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="drag flex h-full items-center justify-center bg-canvas p-8">{children}</div>
}

function Failure({ failure }: { failure: BackendFailure }) {
  const [restarting, setRestarting] = useState(false)
  const m = useT()
  const remote = failure.kind === 'remote'
  return (
    <div className="flex w-full max-w-xl flex-col gap-4">
      <div className="flex items-center gap-2">
        <TriangleAlert size={20} className="text-danger" />
        <h1 className="text-display text-fg">{remote ? m.shell.backend.remoteFailed : m.shell.backend.failed}</h1>
      </div>
      <Callout tone="danger">
        <span className="selectable text-fg">{failureText(m, failure)}</span>
      </Callout>
      <div className="flex gap-2">
        <Button
          size="lg"
          variant="primary"
          icon={<RotateCw size={16} />}
          loading={restarting}
          onClick={() => {
            setRestarting(true)
            void desktop.backend.restart().finally(() => setRestarting(false))
          }}
        >
          {remote ? m.shell.backend.retry : m.common.restartBackend}
        </Button>
        <ConnectionSettings />
      </div>
    </div>
  )
}

function failureText(m: Messages, f: BackendFailure): string {
  const w = m.shell.backend.failure
  switch (f.kind) {
    case 'reported':
      return f.message ?? w.reported
    case 'remote':
      return w.remote[f.refused](f.url)
  }
}

/** The servers to choose among, while the settings cannot be reached. */
function ConnectionSettings() {
  const [open, setOpen] = useState(false)
  const m = useT().shell.backend
  return (
    <>
      <Button size="lg" icon={<Globe size={16} />} onClick={() => setOpen(true)}>
        {m.connectionSettings}
      </Button>
      {open && <ServersDialog onClose={() => setOpen(false)} />}
    </>
  )
}
