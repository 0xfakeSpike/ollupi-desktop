// Settings → Environments: where conversations can run. Each environment is
// a sandbox of one of the providers the server offers, its own machine
// among them (a Cloudflare sandbox when it was started with one). ollupi
// keeps the list and sends each change; the page only asks it to add,
// rename or delete one. A conversation keeps the environment it was started
// in and a workspace is a folder of one, so the user's first environment and
// any environment in use stay: ollupi refuses to remove them.

import type { EnvironmentRow } from '@ollupi/protocol'
import { Button, Field, IconButton, Input, Select } from '@ollupi/ui'
import { ChevronRight, Cloud, Laptop, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  addEnvironment,
  defaultEnvironment,
  deleteEnvironment,
  environmentName,
  listedEnvironments,
  onThisMachine,
  providerName,
  renameEnvironment,
  useEnvironments,
} from '../../domains/environments'
import { useT } from '../../i18n'
import { desktop } from '../../platform/desktop'
import type { CloudflareSandboxSettings } from '../../../../shared/ipc'

export function EnvironmentsSection() {
  const m = useT()
  const t = m.conversation.environments
  const list = useEnvironments((s) => s.list)
  const providers = useEnvironments((s) => s.providers)
  const first = defaultEnvironment(list)
  const environments = listedEnvironments(list, providers)
  const choices = providers.filter((p) => !p.existingOnly)
  const [name, setName] = useState('')
  const [provider, setProvider] = useState<string>()

  const chosen = choices.find((p) => p.id === provider)?.id ?? choices[0]?.id

  const add = async (): Promise<void> => {
    const named = name.trim()
    if (!named || !chosen) return
    // The list follows through environment/changed, whether the name was
    // taken or the server refused it.
    if (await addEnvironment(named, chosen)) setName('')
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y divide-canvas rounded-3xl bg-surface">
        {environments.map((environment) => (
          <Row key={environment.id} environment={environment} first={environment.id === first?.id} />
        ))}
      </ul>
      <p className="-mt-2 text-small text-fg-subtle">{t.renameHint}</p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void add()
        }}
      >
        <div className="flex items-center gap-2">
          <Input
            value={name}
            aria-label={t.namePlaceholder}
            placeholder={t.namePlaceholder}
            className="min-w-0 flex-1"
            onChange={(e) => setName(e.target.value)}
          />
          {choices.length > 0 && (
            <Select aria-label={t.provider} className="max-w-40" value={chosen} onChange={(e) => setProvider(e.target.value)}>
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {providerName(c.id, providers)}
                </option>
              ))}
            </Select>
          )}
          <Button type="submit" size="sm" disabled={!name.trim() || !chosen}>
            {t.add}
          </Button>
        </div>
      </form>
      <CloudflareBridge configured={providers.some((p) => p.id === 'cloudflare')} />
    </div>
  )
}

/** One environment: its name, renamed in place, what sandbox it is, and but
 * for the user's first the way to remove it. */
function Row({ environment, first }: { environment: EnvironmentRow; first: boolean }) {
  const t = useT().conversation.environments
  const providers = useEnvironments((s) => s.providers)
  const shown = environmentName(environment)
  const [name, setName] = useState(shown)
  // A rename lands through environment/changed, as does one made elsewhere.
  useEffect(() => setName(shown), [shown])
  const Icon = onThisMachine(environment) ? Laptop : Cloud
  const provider = providerName(environment.provider, providers)
  const connection = providers.find((p) => p.id === environment.provider)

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
          <Icon size={14} className="shrink-0 text-fg-muted" aria-hidden />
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
          </dl>
          {!connection && <p className="text-small text-fg-subtle">{t.unavailableProvider}</p>}
          {first && <p className="text-small text-fg-subtle">{t.firstStays}</p>}
        </div>
      </details>
    </li>
  )
}

function CloudflareBridge({ configured }: { configured: boolean }) {
  const t = useT().conversation.environments
  const [settings, setSettings] = useState<CloudflareSandboxSettings | null>()
  const [url, setURL] = useState('')
  const [token, setToken] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const endpoint = useEnvironments((s) => s.providers.find((p) => p.id === 'cloudflare')?.endpoint)

  useEffect(() => {
    let live = true
    void desktop.local.cloudflare().then((value) => {
      if (live) {
        setSettings(value ?? null)
        setURL(value?.url || endpoint || '')
      }
    }).catch((err: unknown) => {
      if (live) setError(err instanceof Error ? err.message : String(err))
    })
    return () => { live = false }
  }, [endpoint])

  if (!settings) {
    if (error) return <p role="alert" className="text-small text-fg">{error}</p>
    return settings === null && !configured ? <p className="text-small text-fg-subtle">{t.remoteCloudflare}</p> : null
  }

  const savedToken = settings.hasToken && url.trim().replace(/\/+$/, '') === settings.url
  const save = async () => {
    setSaving(true)
    setError('')
    try {
      await desktop.local.saveCloudflare({ url, token })
      setToken('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }
  return (
    <details className="rounded-2xl bg-surface px-3 py-2">
      <summary className="cursor-pointer text-ui font-medium">{t.cloudflareBridge}</summary>
      <form className="mt-2 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label={t.endpoint}>
          <Input value={url} onChange={(e) => setURL(e.target.value)} type="url" required disabled={saving} />
        </Field>
        <Field label="Token" hint={settings.hasToken ? t.tokenKeep : undefined}>
          <Input value={token} onChange={(e) => setToken(e.target.value)} type="password" autoComplete="off" disabled={saving} />
        </Field>
        {error && <p role="alert" className="text-small text-fg">{error}</p>}
        <Button type="submit" size="sm" disabled={!url.trim() || !token.trim() && !savedToken} loading={saving}>
          {t.saveCloudflare}
        </Button>
      </form>
    </details>
  )
}
