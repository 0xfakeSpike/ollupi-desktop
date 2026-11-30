import type { SandboxProviderRow } from '@ollupi/protocol'
import { Button, Field, Input, Select } from '@ollupi/ui'
import { useEffect, useState } from 'react'
import type { CloudflareSandboxSettings, MacSandboxSettings } from '../../../../shared/ipc'
import { addEnvironment } from '../../domains/environments'
import { useT } from '../../i18n'
import { desktop } from '../../platform/desktop'

type ServiceType = 'mac' | 'cloudflare'
type ServiceDraft = { url: string; token: string; rootPath: string }
export type SandboxRootChange = { provider: ServiceType; rootPath: string }

export function SandboxServices({ providers, rootChange, onAdded }: {
  providers: readonly SandboxProviderRow[]; rootChange?: SandboxRootChange; onAdded(): void
}) {
  const t = useT().conversation.environments
  const [macSettings, setMacSettings] = useState<MacSandboxSettings>()
  const [cloudflareSettings, setCloudflareSettings] = useState<CloudflareSandboxSettings | null>()
  const [macError, setMacError] = useState('')
  const [cloudflareError, setCloudflareError] = useState('')
  const [selectedType, setSelectedType] = useState<string>()
  const [name, setName] = useState('')
  const [adding, setAdding] = useState(false)
  const [drafts, setDrafts] = useState<Partial<Record<ServiceType, ServiceDraft>>>({})
  const [pending, setPending] = useState<'choose' | 'save'>()
  const [savedMac, setSavedMac] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!rootChange) return
    const { provider, rootPath } = rootChange
    if (provider === 'mac') setMacSettings((current) => current && { ...current, rootPath })
    else setCloudflareSettings((current) => current && { ...current, rootPath })
    setDrafts((current) => {
      const draft = current[provider]
      return draft ? { ...current, [provider]: { ...draft, rootPath } } : current
    })
  }, [rootChange])

  useEffect(() => {
    let live = true
    void desktop.servers.read().then(({ active, servers }) =>
      !active || servers.some((server) => server.id === active && server.managed)
        ? desktop.local.macSandbox()
        : undefined,
    ).then((settings) => {
      if (live) setMacSettings(settings)
    }).catch((err: unknown) => {
      if (live) setMacError(readError(err))
    })
    return () => { live = false }
  }, [providers])

  const cloudflare = providers.find((provider) => provider.id === 'cloudflare')
  const cloudflareEndpoint = cloudflare?.endpoint
  useEffect(() => {
    let live = true
    void desktop.local.cloudflare().then((settings) => {
      if (live) {
        setCloudflareSettings(settings ?? null)
        setCloudflareError('')
      }
    }).catch((err: unknown) => {
      if (live) setCloudflareError(readError(err))
    })
    return () => { live = false }
  }, [cloudflareEndpoint])

  const options = new Map(providers.map((provider) => [provider.id, provider.name]))
  if (macSettings) options.set('mac', t.localMacSandbox)
  if (cloudflareSettings && !options.has('cloudflare')) options.set('cloudflare', 'Cloudflare')
  const selected = selectedType && options.has(selectedType) ? selectedType : options.keys().next().value
  const type: ServiceType | undefined = selected === 'mac' || selected === 'cloudflare' ? selected : undefined
  const settings = type === 'mac' ? macSettings : type === 'cloudflare' ? cloudflareSettings : undefined
  const canAdd = providers.some((provider) => provider.id === selected)
  const loadErrors = [macError, cloudflareError].filter(Boolean)
  const showRemoteCloudflareHint = cloudflareSettings === null && !cloudflare
  if (!selected) {
    return loadErrors.length > 0
      ? <p role="alert" className="text-small text-fg">{loadErrors.join(' ')}</p>
      : showRemoteCloudflareHint && <p className="text-small text-fg-subtle">{t.remoteCloudflare}</p>
  }

  const isMac = type === 'mac'
  const draft = (type && drafts[type]) || {
    url: settings?.url || (type === 'cloudflare' ? cloudflareEndpoint ?? '' : ''),
    token: '',
    rootPath: settings?.rootPath ?? '',
  }
  const { url, token, rootPath } = draft
  const updateDraft = (change: Partial<ServiceDraft>) => {
    if (!type) return
    setDrafts((previous) => ({ ...previous, [type]: { ...(previous[type] ?? draft), ...change } }))
    setError('')
    if (isMac) setSavedMac(false)
  }
  const keptCloudflareToken = cloudflareSettings?.hasToken && url.trim().replace(/\/+$/, '') === cloudflareSettings.url
  const tokenHint = isMac
    ? settings?.hasToken ? t.macSandboxKeepToken : t.macSandboxAutoToken
    : settings?.hasToken ? t.tokenKeep : undefined

  const chooseRoot = async () => {
    setPending('choose')
    setError('')
    try {
      const path = await desktop.local.chooseMacSandboxRoot()
      if (path !== null) updateDraft({ rootPath: path })
    } catch (err) {
      setError(readError(err))
    } finally {
      setPending(undefined)
    }
  }

  const save = async () => {
    if (!type || !settings || pending || adding) return
    setPending('save')
    setError('')
    try {
      if (isMac) {
        setSavedMac(false)
        setMacSettings(await desktop.local.saveMacSandbox({ url, token: token.trim() || undefined, rootPath }))
        setSavedMac(true)
      } else {
        await desktop.local.saveCloudflare({ url, token, rootPath })
        setDrafts((previous) => ({ ...previous, cloudflare: { ...draft, token: '' } }))
        const saved = await desktop.local.cloudflare()
        if (!saved) return
        setCloudflareSettings(saved)
      }
      setDrafts((previous) => ({ ...previous, [type]: undefined }))
    } catch (err) {
      setError(readError(err))
    } finally {
      setPending(undefined)
    }
  }

  const add = async () => {
    if (!canAdd || !name.trim() || pending || adding) return
    setAdding(true)
    try {
      if (await addEnvironment(name.trim(), selected)) onAdded()
    } finally {
      setAdding(false)
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-surface px-3 py-2">
      <h3 className="text-ui font-medium">{t.sandboxServices}</h3>
        <Field label={t.sandboxServiceType}>
          <Select value={selected} disabled={!!pending || adding} onChange={(e) => {
            setSelectedType(e.target.value)
            setError('')
          }}>
            {[...options].map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </Select>
        </Field>
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void add() }}>
        <Input value={name} aria-label={t.namePlaceholder} placeholder={t.namePlaceholder}
          className="min-w-0 flex-1" disabled={!canAdd || adding} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" size="sm" disabled={!canAdd || !name.trim() || !!pending || adding} loading={adding}>{t.add}</Button>
      </form>
      {settings && <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label={t.endpoint} hint={isMac ? t.macSandboxEndpointHint : undefined}>
          <Input value={url} onChange={(e) => updateDraft({ url: e.target.value })} type="url" required disabled={!!pending} />
        </Field>
        <Field label="Token" hint={tokenHint}>
          <Input value={token} onChange={(e) => updateDraft({ token: e.target.value })} type="password" autoComplete="off" disabled={!!pending} />
        </Field>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-40 flex-1">
            <Field label={t.sandboxBaseDirectory}>
              <Input
                value={rootPath}
                onChange={(e) => updateDraft({ rootPath: e.target.value })}
                placeholder={isMac ? macSettings?.defaultRootPath : '/workspace'}
                disabled={!!pending}
              />
            </Field>
          </div>
          {isMac && (
            <Button type="button" variant="ghost" size="sm" disabled={!!pending} onClick={() => void chooseRoot()}>
              {t.chooseMacSandboxRoot}
            </Button>
          )}
        </div>
        <p className="text-small text-fg-subtle">{isMac ? t.macSandboxRootHint : t.cloudflareSandboxRootHint}</p>
        {(error || loadErrors.length > 0) && <p role="alert" className="text-small text-fg">{error || loadErrors.join(' ')}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={!!pending || adding || !url.trim() || !isMac && !token.trim() && !keptCloudflareToken} loading={pending === 'save'}>
            {isMac ? t.saveMacSandbox : t.saveCloudflare}
          </Button>
          {isMac && <p role="status" className="text-small text-fg-subtle">{savedMac ? t.macSandboxSaved : t.macSandboxRestart}</p>}
        </div>
      </form>}
      {type === 'cloudflare' && showRemoteCloudflareHint && <p className="text-small text-fg-subtle">{t.remoteCloudflare}</p>}
    </section>
  )
}

function readError(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
