// Settings → Environments: where conversations can run. Each environment is
// a sandbox of one of the providers the server offers, its own machine
// among them (a Cloudflare sandbox when it was started with one). ollupi
// keeps the list and sends each change; the page only asks it to add,
// rename or delete one. A conversation keeps the environment it was started
// in and a workspace is a folder of one, so the user's first environment and
// any environment in use stay: ollupi refuses to remove them.

import type { EnvironmentRow } from '@ollupi/protocol'
import { Button, IconButton, Input } from '@ollupi/ui'
import { Box, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import {
  defaultEnvironment,
  deleteEnvironment,
  listedEnvironments,
  providerName,
  renameEnvironment,
  useEnvironments,
} from '../../domains/environments'
import { useT } from '../../i18n'
import { desktop } from '../../platform/desktop'
import { SandboxServices, type SandboxRootChange } from './SandboxServices'

export function EnvironmentsSection() {
  const m = useT()
  const t = m.conversation.environments
  const list = useEnvironments((s) => s.list)
  const providers = useEnvironments((s) => s.providers)
  const first = defaultEnvironment(list)
  const environments = listedEnvironments(list, providers)
  const [managed, setManaged] = useState(false)
  const [rootChange, setRootChange] = useState<SandboxRootChange>()
  const [adding, setAdding] = useState(false)
  const addPanel = useId()

  useEffect(() => {
    let live = true
    void activeServerIsManaged().then((value) => {
      if (live) setManaged(value)
    }).catch(() => {
      if (live) setManaged(false)
    })
    return () => { live = false }
  }, [providers])

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y divide-canvas rounded-3xl bg-surface">
        {environments.map((environment) => (
          <Row key={environment.id} environment={environment} first={environment.id === first?.id}
            managed={managed} onRootSaved={setRootChange} />
        ))}
      </ul>
      <p className="-mt-2 text-small text-fg-subtle">{t.renameHint}</p>
      <Button type="button" variant="ghost" size="sm" className="self-start"
        aria-expanded={adding} aria-controls={addPanel} onClick={() => setAdding(!adding)}>
        {!adding && <Plus size={16} aria-hidden />}
        {adding ? m.common.cancel : t.addEnvironment}
      </Button>
      <div id={addPanel} hidden={!adding}>
        {adding && <SandboxServices providers={providers} rootChange={rootChange} onAdded={() => setAdding(false)} />}
      </div>
    </div>
  )
}
/** One environment: its name, renamed in place, what sandbox it is, and but
 * for the user's first the way to remove it. */
function Row({ environment, first, managed, onRootSaved }: {
  environment: EnvironmentRow; first: boolean; managed: boolean; onRootSaved(change: SandboxRootChange): void
}) {
  const t = useT().conversation.environments
  const providers = useEnvironments((s) => s.providers)
  const shown = environment.name
  const [name, setName] = useState(shown)
  // A rename lands through environment/changed, as does one made elsewhere.
  useEffect(() => setName(shown), [shown])
  const provider = providerName(environment.provider, providers)
  const connection = providers.find((p) => p.id === environment.provider)
  const editableRoot = managed && connection?.endpoint &&
    (environment.provider === 'mac' || environment.provider === 'cloudflare') ? environment.provider : undefined

  const rename = async () => {
    const next = name.trim()
    if (!next || next === shown) {
      setName(shown)
      return
    }
    // A refused rename leaves the old name, which the input then shows again.
    if (!(await renameEnvironment(environment.id, next))) setName(shown)
  }

  const remove = async () => {
    if (!confirm(t.removeConfirm(shown))) return
    await deleteEnvironment(environment.id)
  }

  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-2xl px-3 py-2 hover:bg-canvas/50 focus-visible:outline focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
          <ChevronRight size={14} className="shrink-0 text-fg-muted group-open:rotate-90" aria-hidden />
          <Box size={14} className="shrink-0 text-fg-muted" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{shown}</span>
          <span className="shrink-0 text-small text-fg-subtle">{provider}</span>
        </summary>
        <div className="flex flex-col gap-2 px-3 pb-3 pl-11">
          <div className="flex items-center gap-2">
            <Input
              value={name}
              aria-label={t.rename}
              className="h-6 min-w-0 max-w-52 border-transparent px-1.5"
              onChange={(e) => setName(e.target.value)}
              onBlur={() => void rename()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key === 'Escape') setName(shown)
              }}
            />
            {!first && (
              <IconButton label={`${t.remove} ${shown}`} size="sm" onClick={() => void remove()}>
                <Trash2 size={14} />
              </IconButton>
            )}
          </div>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-small">
            <dt className="text-fg-subtle">{t.provider}</dt>
            <dd>{provider}</dd>
            <dt className="text-fg-subtle">ID</dt>
            <dd className="break-all font-mono">{environment.id}</dd>
            {connection?.endpoint && (
              <>
                <dt className="text-fg-subtle">{t.endpoint}</dt>
                <dd className="break-all font-mono">{connection.endpoint}</dd>
                <dt className="text-fg-subtle">Token</dt>
                <dd>{connection.tokenConfigured ? t.tokenConfigured : t.unavailableProvider}</dd>
              </>
            )}
            {(connection?.rootPath || editableRoot) && (
              <>
                <dt className="text-fg-subtle">{t.sandboxBaseDirectory}</dt>
                <dd>
                  {editableRoot
                    ? <SandboxRootEditor key={editableRoot + ':' + connection?.endpoint}
                        provider={editableRoot} activeRoot={connection?.rootPath} onRootSaved={onRootSaved} />
                    : <span className="break-all font-mono">{connection?.rootPath}</span>}
                </dd>
              </>
            )}
          </dl>
          {!connection && <p className="text-small text-fg-subtle">{t.unavailableProvider}</p>}
          {first && <p className="text-small text-fg-subtle">{t.firstStays}</p>}
        </div>
      </details>
    </li>
  )
}

type EditableProvider = SandboxRootChange['provider']

async function activeServerIsManaged(): Promise<boolean> {
  const { active, servers } = await desktop.servers.read()
  return servers.some((server) => server.id === active && server.managed)
}

async function currentRootSettings(provider: EditableProvider) {
  if (!(await activeServerIsManaged())) return
  return provider === 'mac' ? desktop.local.macSandbox() : desktop.local.cloudflare()
}

function SandboxRootEditor({ provider, activeRoot, onRootSaved }: {
  provider: EditableProvider; activeRoot?: string; onRootSaved(change: SandboxRootChange): void
}) {
  const m = useT()
  const t = m.conversation.environments
  const [original, setOriginal] = useState<{ url: string; rootPath: string }>()
  const [rootPath, setRootPath] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [savedMacRoot, setSavedMacRoot] = useState<string>()
  const isMac = provider === 'mac'

  const start = async () => {
    setPending(true)
    setError('')
    try {
      const current = await currentRootSettings(provider)
      if (!current?.url || !isMac && !current.hasToken) throw new Error(t.unavailableProvider)
      setOriginal(current)
      setRootPath(current.rootPath)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setPending(false)
    }
  }

  const choose = async () => {
    setPending(true)
    setError('')
    try {
      const path = await desktop.local.chooseMacSandboxRoot()
      if (path !== null) setRootPath(path)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setPending(false)
    }
  }

  const save = async () => {
    if (!original || pending || rootPath.trim() === original.rootPath) return
    setPending(true)
    setError('')
    try {
      const current = await currentRootSettings(provider)
      if (!current?.url || !isMac && !current.hasToken) throw new Error(t.unavailableProvider)
      if (current.url !== original.url || current.rootPath !== original.rootPath) {
        throw new Error(t.sandboxRootChanged)
      }
      if (isMac) {
        const saved = await desktop.local.saveMacSandbox({ url: current.url, rootPath })
        setSavedMacRoot(saved.rootPath)
        onRootSaved({ provider, rootPath: saved.rootPath })
      } else {
        await desktop.local.saveCloudflare({ url: current.url, rootPath, token: '' })
        const saved = await desktop.local.cloudflare()
        if (saved) onRootSaved({ provider, rootPath: saved.rootPath })
      }
      setOriginal(undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        {activeRoot && <span className="break-all font-mono">{activeRoot}</span>}
        {!original && <Button type="button" size="sm" variant="ghost" disabled={pending}
          onClick={() => void start()}>{t.editSandboxRoot}</Button>}
      </div>
      {original && (
        <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); void save() }}>
          <div className="flex flex-wrap items-center gap-2">
            <Input aria-label={t.sandboxBaseDirectory} className="min-w-0 flex-1" value={rootPath}
              disabled={pending} onChange={(event) => setRootPath(event.target.value)} />
            {isMac && <Button type="button" size="sm" variant="ghost" disabled={pending}
              onClick={() => void choose()}>{t.chooseMacSandboxRoot}</Button>}
          </div>
          <p className="text-small text-fg-subtle">{t.sharedSandboxRoot}</p>
          <p className="text-small text-fg-subtle">{isMac ? t.macSandboxRootHint : t.cloudflareSandboxRootHint}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" disabled={pending || rootPath.trim() === original.rootPath}>
              {isMac ? t.saveMacSandbox : t.saveCloudflare}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={pending}
              onClick={() => { setOriginal(undefined); setError('') }}>{m.common.cancel}</Button>
          </div>
        </form>
      )}
      {savedMacRoot && savedMacRoot !== activeRoot && <p role="status" className="text-small text-fg-subtle">
        {t.macSandboxSaved} <span className="break-all font-mono">{savedMacRoot}</span>
      </p>}
      {error && <p role="alert" className="text-small text-fg">{error}</p>}
    </div>
  )
}
