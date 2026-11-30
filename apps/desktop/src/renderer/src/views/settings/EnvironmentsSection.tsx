// Settings → Environments: where conversations can run. Each environment is
// a sandbox of one of the providers the server offers, its own machine
// among them (a Cloudflare sandbox when it was started with one). ollupi
// keeps the list and sends each change; the page only asks it to add,
// rename or delete one. A conversation keeps the environment it was started
// in and a workspace is a folder of one, so the user's first environment and
// any environment in use stay: ollupi refuses to remove them.

import type { EnvironmentRow } from '@ollupi/protocol'
import { Button, IconButton, Input, Select } from '@ollupi/ui'
import { ChevronRight, Cloud, Laptop, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  addEnvironment,
  defaultEnvironment,
  deleteEnvironment,
  environmentName,
  LOCAL_PROVIDER,
  onThisMachine,
  providerName,
  renameEnvironment,
  useEnvironments,
} from '../../domains/environments'
import { useT } from '../../i18n'

export function EnvironmentsSection() {
  const m = useT()
  const t = m.conversation.environments
  const list = useEnvironments((s) => s.list)
  const providers = useEnvironments((s) => s.providers)
  const first = defaultEnvironment(list)
  const [name, setName] = useState('')
  const [provider, setProvider] = useState<string>()

  const choices = [
    { id: LOCAL_PROVIDER, name: providerName(LOCAL_PROVIDER, providers) },
    ...providers.filter((p) => p.id !== LOCAL_PROVIDER).map((p) => ({ id: p.id, name: p.name })),
  ]
  const chosen = provider ?? providers[0]?.id ?? LOCAL_PROVIDER

  const add = async (): Promise<void> => {
    const named = name.trim()
    if (!named) return
    // The list follows through environment/changed, whether the name was
    // taken or the server refused it.
    if (await addEnvironment(named, chosen)) setName('')
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y divide-canvas rounded-3xl bg-surface">
        {list.map((environment) => (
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
          {/* One provider needs no choosing: a new environment is another
              sandbox of it. */}
          {choices.length > 1 && (
            <Select aria-label={t.provider} className="max-w-40" value={chosen} onChange={(e) => setProvider(e.target.value)}>
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
          <Button type="submit" size="sm" disabled={!name.trim()}>
            {t.add}
          </Button>
        </div>
      </form>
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
          </dl>
          {first && <p className="text-small text-fg-subtle">{t.firstStays}</p>}
        </div>
      </details>
    </li>
  )
}
