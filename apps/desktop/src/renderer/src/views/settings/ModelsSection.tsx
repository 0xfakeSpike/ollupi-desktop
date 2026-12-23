// The models the deployment serves: ollupi's catalog, the providers every
// profile runs on, each an API of one type (OpenAI compatible, Anthropic or
// Gemini) with its account and key, and the models it serves. The operator
// sets it whole over the gateway; ollupi checks it, and new turns run on it
// at once. A connection that is not the operator's only chooses among the
// models. Which model this profile's conversations start with is its own
// choice, kept in its settings.

import { formatTokens } from '@ollupi/core'
import { Badge, Button, Callout, Checkbox, cn, Details, Dialog, EmptyState, Field, IconButton, Input, ListSkeleton, Select, Spinner, Switch } from '@ollupi/ui'
import { ChevronRight, Cpu, Eye, EyeOff, KeyRound, Pencil, Plus, RotateCw, Star, Trash2 } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { apiTypes, type ApiType, type ListedModel } from '../../../../shared/ipc'
import { saveCatalog, useCatalog } from '../../domains/catalog'
import {
  addModels,
  addProvider,
  apiTypeOf,
  cannotRemove,
  cannotRemoveProvider,
  count,
  DEFAULT_CONTEXT,
  editModel,
  editProvider,
  imagesByDefault,
  limitsOf,
  modelId,
  modelsOf,
  removeModel,
  removeProvider,
  type ModelFields,
  type Provider,
  type ProviderFields,
  type ProviderModel,
  type TypedLimits,
} from '../../domains/providers'
import { useBalance } from '../../domains/balance'
import { useModelList, type ModelListState } from '../../domains/modelList'
import { useModels } from '../../domains/models'
import { notify } from '../../domains/notices'
import { setStartModel, useSettings } from '../../domains/settings'
import { FIELDS, leaning } from '../common/areas'
import { useLocale, useT } from '../../i18n'

export type Editing = { kind: 'provider'; index?: number } | { kind: 'model'; provider: number; index?: number }

interface EditorProps {
  editing: Editing | undefined
  setEditing(value: Editing | undefined): void
}

export function ModelsSection(props: EditorProps) {
  const operator = useCatalog((s) => s.operator)
  if (operator === false) return <ChooseModels />
  return <Catalog {...props} />
}

/** The catalog, which this connection may change. */
function Catalog({ editing, setEditing }: EditorProps) {
  const m = useT()
  const providers = useCatalog((s) => s.list)
  const start = useModels((s) => s.fallback)
  const learnModel = useSettings((s) => s.settings?.learnModel)

  if (!providers) {
    // Nothing read yet: the list's own shape, without the add button it would
    // put at the end of an empty page.
    return (
      <div role="status" aria-label={m.settings.models.loading}>
        <ListSkeleton rows={2} row="h-20 rounded-3xl" />
      </div>
    )
  }

  /** Saves the catalog as an edit leaves it; true when ollupi took it. */
  const save = (next: Provider[]): Promise<boolean> => saveCatalog(next)

  return (
    <>
      {providers.length === 0 ? (
        // Nothing to list yet: say what goes here, and put the one way in
        // where the list would start.
        <EmptyState
          icon={<Cpu size={20} />}
          title={m.settings.models.noProviders.title}
          action={
            <Button icon={<Plus size={14} />} onClick={() => setEditing({ kind: 'provider' })}>
              {m.settings.models.addProvider}
            </Button>
          }
        >
          {m.settings.models.noProviders.hint}
        </EmptyState>
      ) : (
        <>
          {providers.map((p, i) => (
            <ProviderCard
              key={`${i}:${p.id}`}
              provider={p}
              start={start}
              memoryModel={learnModel || undefined}
              onEdit={() => setEditing({ kind: 'provider', index: i })}
              onRemove={() => {
                const reason = cannotRemoveProvider(providers, i)
                if (reason) return notify(m.errors.modelRemoval[reason], 'info')
                if (confirm(m.settings.models.confirmRemoveProvider(p.id, m.settings.models.renamed))) void save(removeProvider(providers, i))
              }}
              onAddModel={() => setEditing({ kind: 'model', provider: i })}
              onEditModel={(j) => setEditing({ kind: 'model', provider: i, index: j })}
              onRemoveModel={(j) => {
                const reason = cannotRemove(providers)
                if (reason) return notify(m.errors.modelRemoval[reason], 'info')
                if (confirm(m.settings.models.confirmRemoveModel(modelId(p.id, modelsOf(p)[j]!.name), m.settings.models.renamed))) void save(removeModel(providers, i, j))
              }}
              onMakeDefault={(j) => void setStartModel(modelId(p.id, modelsOf(p)[j]!.name))}
            />
          ))}
        </>
      )}
      {editing?.kind === 'provider' && (
        <ProviderDialog
          provider={editing.index === undefined ? undefined : providers[editing.index]}
          taken={providers.filter((_, i) => i !== editing.index).map((p) => p.id)}
          onClose={() => setEditing(undefined)}
          onSave={async (fields, added) => {
            const next = editing.index === undefined
              ? addProvider(providers, fields, added)
              : addModels(editProvider(providers, editing.index, fields), editing.index, added)
            if (await save(next)) setEditing(undefined)
          }}
        />
      )}
      {editing?.kind === 'model' && (
        <ModelDialog
          provider={providers[editing.provider]!}
          model={editing.index === undefined ? undefined : modelsOf(providers[editing.provider]!)[editing.index]}
          taken={modelsOf(providers[editing.provider]!).filter((_, i) => i !== editing.index).map((m) => m.name)}
          onClose={() => setEditing(undefined)}
          onSave={async (fields) => {
            const next = editing.index === undefined
              ? addModels(providers, editing.provider, [fields])
              : editModel(providers, editing.provider, editing.index, fields)
            if (await save(next)) setEditing(undefined)
          }}
        />
      )}
    </>
  )
}

/** The models a connection that is not the operator's chooses among: which
 * one this profile's conversations start with is its own. */
function ChooseModels() {
  const m = useT()
  const c = m.settings.models.card
  const list = useModels((s) => s.list)
  const start = useModels((s) => s.fallback)
  const learnModel = useSettings((s) => s.settings?.learnModel)
  return (
    <>
      <Callout>{m.settings.models.readOnly}</Callout>
      {list.length === 0 ? (
        <EmptyState icon={<Cpu size={20} />} title={m.settings.models.noModels.title}>
          {m.settings.models.noModels.hint}
        </EmptyState>
      ) : (
        <ul className="management-card flex flex-col divide-y divide-line">
          {list.map((model) => {
            const isDefault = model.connection === start
            return (
              <li key={model.connection} className="flex items-center gap-3 px-4 py-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="selectable truncate text-ui font-semibold text-fg">{model.connection}</span>
                  {isDefault && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink/10 px-2 py-0.5 text-caption font-semibold text-ink"><Star size={11} fill="currentColor" aria-hidden />{c.default}</span>}
                  {learnModel === model.connection && <Badge>{c.memory}</Badge>}
                </div>
                {!isDefault && (
                  <IconButton label={c.makeDefault(model.connection)} size="sm" onClick={() => void setStartModel(model.connection)}>
                    <Star size={14} />
                  </IconButton>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

/** The account's balance, for providers whose API tells it; nothing for
 * the rest. */
function ProviderBalance({ baseUrl, apiKey }: { baseUrl: string; apiKey: string }) {
  const c = useT().settings.models.card
  const locale = useLocale((s) => s.locale)
  const { balance, loading, refresh } = useBalance(baseUrl, apiKey)
  if (!balance) return null
  // An account in two currencies usually holds money in one: an empty one is
  // left out, unless every one is empty.
  const held = balance.amounts.filter((a) => a.amount !== 0)
  const shown = held.length ? held : balance.amounts.slice(0, 1)
  const amount = shown.map((a) => new Intl.NumberFormat(locale, { style: 'currency', currency: a.currency }).format(a.amount)).join(' · ')
  return (
    <>
      <span aria-hidden>·</span>
      <span className="selectable tabular-nums">{c.balance(amount)}</span>
      <IconButton label={c.refreshBalance} size="sm" className="size-5" disabled={loading} onClick={refresh}>
        <RotateCw size={12} className={cn(loading && 'animate-spin')} />
      </IconButton>
    </>
  )
}

/** A provider with more models than this starts folded. */
const UNFOLDED_MODELS = 5

function ProviderCard({
  provider: p,
  start,
  memoryModel,
  onEdit,
  onRemove,
  onAddModel,
  onEditModel,
  onRemoveModel,
  onMakeDefault,
}: {
  provider: Provider
  /** The model this profile's conversations start with. */
  start: string
  /** The model that learns this profile's memories, if it chose one. */
  memoryModel: string | undefined
  onEdit(): void
  onRemove(): void
  onAddModel(): void
  onEditModel(index: number): void
  onRemoveModel(index: number): void
  onMakeDefault(index: number): void
}) {
  const m = useT()
  const c = m.settings.models.card
  const names = modelsOf(p)
  const [open, setOpen] = useState(names.length <= UNFOLDED_MODELS)
  const listId = useId()
  return (
    <section className="management-card flex flex-col">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5">
        <span aria-hidden className={cn('grid size-10 place-items-center rounded-xl text-display text-fg', FIELDS[leaning(p.id)])}>
          {Array.from(p.id)[0]?.toUpperCase()}
        </span>
        <div className="min-w-32 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="selectable min-w-0 truncate text-title text-fg" title={p.id}>{p.id}</h2>
            <Badge>{m.settings.models.types[apiTypeOf(p)].label}</Badge>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-fg-muted">
            <span className="selectable min-w-0 truncate" title={p.baseUrl}>{p.baseUrl || c.noBaseUrl}</span>
            <span className="flex items-center gap-1">
              <KeyRound size={12} aria-hidden />
              {p.apiKey ? c.keySet : c.noKey}
            </span>
            <ProviderBalance baseUrl={p.baseUrl ?? ''} apiKey={p.apiKey ?? ''} />
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="secondary" icon={<Plus size={14} />} onClick={onAddModel}>
            {m.settings.models.addModel}
          </Button>
          <IconButton label={c.edit(p.id)} size="sm" onClick={onEdit}>
            <Pencil size={14} />
          </IconButton>
          <IconButton label={c.remove(p.id)} size="sm" onClick={onRemove}>
            <Trash2 size={14} />
          </IconButton>
        </div>
      </div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen(!open)}
        className={cn('flex items-center gap-1.5 border-t border-line bg-surface/40 px-4 py-2 text-left text-small font-medium text-fg-muted hover:bg-hover focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none', !open && 'rounded-b-2xl')}
      >
        <ChevronRight size={14} aria-hidden className={cn('shrink-0 transition duration-160 ease-standard', open && 'rotate-90')} />
        {c.models(names.length)}
        {!open && names.some((model) => modelId(p.id, model.name) === start) && <Badge>{c.default}</Badge>}
      </button>
      {open && (
        <ul id={listId} className="mx-4 flex flex-col divide-y divide-line">
          {names.map((model, i) => {
            const id = modelId(p.id, model.name)
            const isDefault = id === start
            return (
              <li key={`${i}:${model.name}`} className="flex items-center gap-1 py-3 pl-5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="selectable min-w-0 truncate text-ui font-semibold text-fg" title={model.name}>{model.name}</span>
                    {isDefault && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink/10 px-2 py-0.5 text-caption font-semibold text-ink"><Star size={11} fill="currentColor" aria-hidden />{c.default}</span>}
                    {memoryModel === id && <Badge>{c.memory}</Badge>}
                  </div>
                  <ModelDetails model={model} />
                </div>
                {!isDefault && (
                  <IconButton label={c.makeDefault(id)} size="sm" onClick={() => onMakeDefault(i)}>
                    <Star size={14} />
                  </IconButton>
                )}
                <IconButton label={c.edit(id)} size="sm" onClick={() => onEditModel(i)}>
                  <Pencil size={14} />
                </IconButton>
                <IconButton label={c.remove(id)} size="sm" onClick={() => onRemoveModel(i)}>
                  <Trash2 size={14} />
                </IconButton>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function ModelDetails({ model }: { model: ProviderModel }) {
  const d = useT().settings.models.details
  // What the model can do, in words; the exact limits are in its editor.
  const parts = [
    model.images ? d.images : undefined,
    model.thinking === true ? d.thinkingOn : model.thinking === false ? d.thinkingOff : undefined,
    d.limits(formatTokens(model.limits.input ?? model.limits.context), model.limits.output ? formatTokens(model.limits.output) : undefined),
    model.calls ? d.calls(model.calls) : undefined,
  ].filter(Boolean)
  if (parts.length === 0) return null
  return <div className="mt-0.5 text-small text-fg-subtle">{parts.join(' · ')}</div>
}

function ProviderDialog({
  provider,
  taken,
  onClose,
  onSave,
}: {
  provider: Provider | undefined
  /** The other providers' names; names are unique. */
  taken: string[]
  onClose(): void
  /** The models to add: a new provider's, of which it serves at least one,
   * or more for an existing one. */
  onSave(fields: ProviderFields, models: ModelFields[]): Promise<void>
}) {
  const m = useT()
  const t = m.settings.models.provider
  const [name, setName] = useState(provider?.id ?? '')
  const [type, setType] = useState<ApiType>(provider ? apiTypeOf(provider) : 'openai')
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl ?? '')
  // A new provider starts from a preset: one picked fills in the name, the
  // API and its address, so only the key is left; Other shows every field.
  const [preset, setPreset] = useState<PresetId>()
  const choose = (id: PresetId) => {
    setPreset(id)
    const p = presets.find((x) => x.id === id)!
    if (!p.type) return
    let n: string = p.id
    for (let i = 2; taken.includes(n); i++) n = `${p.id}-${i}`
    setName(n)
    setType(p.type)
    setBaseUrl(p.baseUrl ?? '')
  }
  const custom = !!provider || preset === 'other'
  const [apiKey, setApiKey] = useState(provider?.apiKey ?? '')
  const [showKey, setShowKey] = useState(false)
  const first = useModelForm(name.trim() || 'provider', type, undefined, [])
  const { list, retry } = useModelList(type, baseUrl, apiKey)
  // The checked models, each with its limits as typed.
  const [picked, setPicked] = useState<Picked>({})
  const [saving, setSaving] = useState(false)

  const trimmed = name.trim()
  const nameError = !trimmed ? t.required : trimmed.includes('/') ? t.noSlash : taken.includes(trimmed) ? t.taken : undefined
  const renamed = provider && trimmed !== provider.id && modelsOf(provider).length > 0
  const served = (provider?.models ?? []).map((m) => m.name)
  // Listed models the provider does not serve yet, in the list's order.
  const offered = list.status === 'listed' ? list.models.filter((m) => !served.includes(m.name)) : []
  const chosen = offered.map((m) => m.name).filter((n) => picked[n])
  const chosenModels = chosen.flatMap((n): ModelFields[] => {
    const limits = limitsOf(picked[n]!)
    return limits ? [{ name: n, calls: undefined, thinking: undefined, images: imagesByDefault(type), limits }] : []
  })
  // A new provider's models come from the list when the API gives one;
  // otherwise its first model is typed in.
  const fromList = !provider && offered.length > 0
  const badLimits = chosen.length - chosenModels.length
  // Said beside the button: the field at fault may be scrolled out of view.
  const blocked = !provider && !preset
    ? t.chooseFirst
    : !custom && !apiKey.trim()
    ? t.keyFirst
    : nameError
    ? t.blockedField(t.name, nameError)
    : badLimits > 0
      ? t.badLimits(badLimits)
      : provider
        ? undefined
        : fromList
          ? chosen.length === 0
            ? t.noneChosen
            : undefined
          : first.problem

  const save = async () => {
    setSaving(true)
    await onSave(
      { provider: trimmed, type, baseUrl: baseUrl.trim(), apiKey: apiKey.trim() },
      fromList || provider ? chosenModels : [first.fields],
    )
    setSaving(false)
  }

  return (
    <Dialog
      title={provider ? t.editTitle(provider.id) : t.addTitle}
      closeLabel={m.common.close}
      onClose={onClose}
      footer={
        <>
          <SaveBlocked reason={blocked} />
          <Button size="lg" onClick={onClose}>{m.common.cancel}</Button>
          <Button size="lg" variant="primary" disabled={!!blocked} loading={saving} onClick={() => void save()}>
            {m.common.save}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {!provider && (
          <div role="radiogroup" aria-label={t.choose} className="flex flex-col gap-2">
            <span className="text-ui font-medium text-fg">{t.choose}</span>
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={preset === p.id}
                  onClick={() => choose(p.id)}
                  className={cn(
                    'h-8 rounded-full px-3.5 text-ui font-semibold transition-colors duration-100 ease-standard focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
                    preset === p.id ? 'bg-ink text-ink-fg' : 'bg-selected text-fg-muted hover:text-fg',
                  )}
                >
                  {t.presets[p.id]}
                </button>
              ))}
            </div>
          </div>
        )}
        {(provider || preset) && (
          <>
            <Field label={t.apiKey} hint={custom ? t.apiKeyHint : t.apiKeyFrom(t.presets[preset!])}>
              <div className="flex items-center gap-2">
                <Input
                  value={apiKey}
                  autoFocus={!custom}
                  type={showKey ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono text-small"
                  placeholder={placeholders[type].apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
                <IconButton label={showKey ? t.hideKey : t.showKey} size="sm" onClick={() => setShowKey(!showKey)}>
                  {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </IconButton>
              </div>
            </Field>
            {custom ? (
              <ConnectionFields
                name={name}
                setName={setName}
                nameProblem={trimmed ? nameError : undefined}
                nameHint={renamed ? t.renamedIds(trimmed, m.settings.models.renamed) : t.nameHint}
                type={type}
                setType={setType}
                baseUrl={baseUrl}
                setBaseUrl={setBaseUrl}
                focusName={!provider}
              />
            ) : (
              <Details summary={<span className="text-small text-fg-muted">{t.advanced}</span>}>
                <div className="mt-3 flex flex-col gap-4">
                  <ConnectionFields
                    name={name}
                    setName={setName}
                    nameProblem={trimmed ? nameError : undefined}
                    nameHint={t.nameHint}
                    type={type}
                    setType={setType}
                    baseUrl={baseUrl}
                    setBaseUrl={setBaseUrl}
                    focusName={false}
                  />
                </div>
              </Details>
            )}
          </>
        )}
        {/* What models there are is asked of the service once the key is in. */}
        {!provider && (!preset || (!custom && !apiKey.trim())) ? null : offered.length > 0 ? (
          <ModelPicker title={provider ? t.addModels : t.models} models={offered} picked={picked} onPick={setPicked} />
        ) : provider ? (
          list.status !== 'idle' && (
            <>
              <div className="pt-2 text-ui font-medium text-fg">{t.addModels}</div>
              <ListStatus list={list} retry={retry} existing />
            </>
          )
        ) : (
          <>
            <div className="pt-2 text-ui font-medium text-fg">{t.firstModel}</div>
            <ListStatus list={list} retry={retry} existing={false} />
            {first.form}
          </>
        )}
      </div>
    </Dialog>
  )
}

/** The providers a person most likely has a key for, with where their API
 * answers (an empty address is the API's own). Other shows every field. */
type PresetId = 'deepseek' | 'qwen' | 'kimi' | 'zhipu' | 'openai' | 'anthropic' | 'gemini' | 'other'
const presets: { id: PresetId; type?: ApiType; baseUrl?: string }[] = [
  { id: 'deepseek', type: 'openai', baseUrl: 'https://api.deepseek.com' },
  { id: 'qwen', type: 'openai', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
  { id: 'kimi', type: 'openai', baseUrl: 'https://api.moonshot.cn/v1' },
  { id: 'zhipu', type: 'openai', baseUrl: 'https://open.bigmodel.cn/api/paas/v4' },
  { id: 'openai', type: 'openai', baseUrl: 'https://api.openai.com/v1' },
  { id: 'anthropic', type: 'anthropic', baseUrl: '' },
  { id: 'gemini', type: 'gemini', baseUrl: '' },
  { id: 'other' },
]

/** The provider's name, API and address: in the open for one typed in by
 * hand or saved before, under Advanced for a preset. */
function ConnectionFields({
  name,
  setName,
  nameProblem,
  nameHint,
  type,
  setType,
  baseUrl,
  setBaseUrl,
  focusName,
}: {
  name: string
  setName(name: string): void
  nameProblem: string | undefined
  nameHint: string
  type: ApiType
  setType(type: ApiType): void
  baseUrl: string
  setBaseUrl(url: string): void
  focusName: boolean
}) {
  const m = useT()
  const t = m.settings.models.provider
  return (
    <>
      <Field label={t.name} error={nameProblem} hint={nameHint}>
        <Input value={name} autoFocus={focusName} spellCheck={false} placeholder={t.namePlaceholder} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t.type} hint={m.settings.models.types[type].hint}>
        <Select className="max-w-60" value={type} onChange={(e) => setType(e.target.value as ApiType)}>
          {apiTypes.map((a) => (
            <option key={a} value={a}>
              {m.settings.models.types[a].label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t.baseUrl} hint={t.baseUrlHint}>
        <Input value={baseUrl} spellCheck={false} className="font-mono text-small" placeholder={placeholders[type].baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
      </Field>
    </>
  )
}

/** Why a dialog cannot be saved yet. */
function SaveBlocked({ reason }: { reason: string | undefined }) {
  return reason ? <span className="mr-auto min-w-0 self-center text-small text-fg-muted">{reason}</span> : null
}

/** What each API's base URL and key look like; an empty base URL is the
 * API's own. */
const placeholders: Record<ApiType, { baseUrl: string; apiKey: string }> = {
  openai: { baseUrl: 'https://api.deepseek.com', apiKey: 'sk-...' },
  anthropic: { baseUrl: 'https://api.anthropic.com', apiKey: 'sk-ant-...' },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com', apiKey: 'AIza...' },
}

/** Why there is no list to choose from, while there is none. existing is
 * for a provider already saved, which needs no model typed in. */
function ListStatus({ list, retry, existing }: { list: ModelListState; retry(): void; existing: boolean }) {
  const t = useT().settings.models.provider
  if (list.status === 'idle') return null
  if (list.status === 'loading') {
    return (
      <div className="flex items-center gap-2 text-small text-fg-subtle">
        <Spinner size={14} />
        {t.listing}
      </div>
    )
  }
  if (list.status === 'listed') return <div className="text-small text-fg-subtle">{existing && list.models.length ? t.allAdded : t.noneListed}</div>
  return (
    <div className="flex items-start gap-3 text-small">
      <span className="selectable min-w-0 flex-1 text-fg-muted">
        {t.listFailed(list.error)} {!existing && t.byHand}
      </span>
      <Button size="sm" icon={<RotateCw size={14} />} onClick={retry}>
        {t.retry}
      </Button>
    </div>
  )
}

/** Checked models by name, with their limits as typed. */
type Picked = Record<string, TypedLimits>

const limitParts = ['context', 'input', 'output'] as const

/** A limit as a form holds it, empty when it is not known. */
const typedLimit = (n: number | undefined) => (n ? String(n) : '')

/** A model's limits as inputs, each named: filled in, a number alone would
 * not say which it is. */
function LimitInputs({ model, limits, onChange }: { model: string; limits: TypedLimits; onChange(limits: TypedLimits): void }) {
  const t = useT().settings.models.model
  const placeholders = { context: String(DEFAULT_CONTEXT), input: t.inputPlaceholder, output: t.inputPlaceholder }
  return (
    <div className="flex gap-3">
      {limitParts.map((part) => (
        <label key={part} className="flex min-w-0 flex-1 flex-col gap-1 text-small text-fg-subtle">
          <span>{t[part]}</span>
          <Input
            value={limits[part]}
            inputMode="numeric"
            placeholder={placeholders[part]}
            aria-label={`${model} ${t[part]}`}
            onChange={(e) => onChange({ ...limits, [part]: e.target.value })}
          />
        </label>
      ))}
    </div>
  )
}

/** The listed models to add, as checkboxes; long lists can be filtered. A
 * checked model takes its limits, filled in from the list when the API says
 * them. */
function ModelPicker({ title, models, picked, onPick }: { title: string; models: ListedModel[]; picked: Picked; onPick(picked: Picked): void }) {
  const names = models.map((m) => m.name)
  const m = useT().settings.models
  const t = m.provider
  const [filter, setFilter] = useState('')
  const query = filter.trim().toLowerCase()
  const shown = query ? names.filter((n) => n.toLowerCase().includes(query)) : names
  const chosen = names.filter((n) => picked[n])
  const allShown = shown.length > 0 && shown.every((n) => picked[n])
  const check = (list: string[], on: boolean) => {
    const next = { ...picked }
    for (const n of list) {
      if (!on) delete next[n]
      else {
        const listed = models.find((m) => m.name === n)?.limits
        next[n] ??= { context: typedLimit(listed?.context), input: typedLimit(listed?.input), output: typedLimit(listed?.output) }
      }
    }
    onPick(next)
  }
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <div className="flex items-center gap-2">
        <span className="text-small font-medium text-fg">{title}</span>
        <span className="flex-1 text-small text-fg-subtle">{t.selected(chosen.length, names.length)}</span>
        <Button size="sm" variant="ghost" disabled={shown.length === 0} onClick={() => check(shown, !allShown)}>
          {allShown ? t.clear : t.selectAll}
        </Button>
      </div>
      {names.length > 8 && <Input value={filter} spellCheck={false} placeholder={t.filter} onChange={(e) => setFilter(e.target.value)} />}
      <ul className="flex max-h-72 flex-col overflow-y-auto rounded-2xl bg-surface py-1">
        {shown.map((n) => {
          const limits = picked[n]
          const problem = limits && !limitsOf(limits) ? m.model.limitsError : undefined
          return (
            <li key={n} className="flex flex-col gap-1.5 px-3 py-1">
              <Checkbox checked={!!limits} onChange={(on) => check([n], on)}>
                <span className="selectable truncate font-mono text-small">{n}</span>
              </Checkbox>
              {limits && (
                <div className="flex flex-col gap-1 pb-1 pl-5.5">
                  <LimitInputs model={n} limits={limits} onChange={(next) => onPick({ ...picked, [n]: next })} />
                  {problem && <span className="text-small text-danger">{problem}</span>}
                </div>
              )}
            </li>
          )
        })}
        {shown.length === 0 && <li className="px-3 py-1 text-small text-fg-subtle">{t.noMatch}</li>}
      </ul>
      <span className="text-small text-fg-subtle">{t.pickedHint}</span>
    </div>
  )
}

const DEFAULT = ''

/** The fields of one model, for a model dialog and a new provider's first
 * model: the form, its value, and whether it can be saved. */
function useModelForm(provider: string, type: ApiType, model: ProviderModel | undefined, taken: string[], listed: ListedModel[] = []) {
  const m = useT()
  const t = m.settings.models.model
  const [name, setName] = useState(model?.name ?? '')
  const [calls, setCalls] = useState(model?.calls ? String(model.calls) : '')
  const [thinking, setThinking] = useState(model?.thinking == null ? DEFAULT : String(model.thinking))
  // Until chosen, a new model takes images as its API's models do, even
  // when the provider's type changes.
  const [imagesChosen, setImages] = useState<boolean>()
  const images = imagesChosen ?? (model ? !!model.images : imagesByDefault(type))
  const [typed, setTyped] = useState<TypedLimits>({
    context: typedLimit(model?.limits.context),
    input: typedLimit(model?.limits.input),
    output: typedLimit(model?.limits.output),
  })

  const trimmed = name.trim()
  // What the API says fills what a saved model leaves empty, and replaces a
  // new model's, which may be another listed model's.
  const listedLimits = listed.find((l) => l.name === trimmed)?.limits
  useEffect(() => {
    if (!listedLimits) return
    const fill = (value: string, n: number | undefined) => (model && value) || typedLimit(n)
    setTyped((v) => ({
      context: fill(v.context, listedLimits.context),
      input: fill(v.input, listedLimits.input),
      // Keep a saved automatic budget automatic when refreshing the list.
      output: model ? v.output : typedLimit(listedLimits.output),
    }))
  }, [listedLimits, model])
  const nameError = !trimmed ? t.required : taken.includes(trimmed) ? t.taken(provider) : undefined
  const callsError = calls.trim() && !count(calls) ? t.callsError : undefined
  // ollupi fits a conversation in the model's window with them.
  const limits = limitsOf(typed)
  const limitsError = limits ? undefined : t.limitsError
  const renamed = model && trimmed !== model.name
  const suggestions = useId()

  const fields: ModelFields = {
    name: trimmed,
    calls: count(calls),
    thinking: thinking === DEFAULT ? undefined : thinking === 'true',
    images,
    limits: limits ?? { context: 0, output: 0 },
  }
  const form = (
    <>
      <Field
        label={t.name}
        error={trimmed && nameError}
        hint={renamed ? t.renamedId(modelId(provider, trimmed), m.settings.models.renamed) : t.nameHint}
      >
        <Input
          value={name}
          spellCheck={false}
          className="font-mono text-small"
          placeholder="deepseek-flash"
          list={listed.length ? suggestions : undefined}
          onChange={(e) => setName(e.target.value)}
        />
        {listed.length > 0 && (
          <datalist id={suggestions}>
            {listed.map((l) => (
              <option key={l.name} value={l.name} />
            ))}
          </datalist>
        )}
      </Field>
      <Field label={t.calls} error={callsError} hint={t.callsHint}>
        <Input value={calls} inputMode="numeric" className="max-w-32" placeholder={t.callsPlaceholder} onChange={(e) => setCalls(e.target.value)} />
      </Field>
      <Field label={t.thinking} hint={t.thinkingHint}>
        <Select className="max-w-48" value={thinking} onChange={(e) => setThinking(e.target.value)}>
          <option value={DEFAULT}>{t.thinkingDefault}</option>
          <option value="true">{t.on}</option>
          <option value="false">{t.off}</option>
        </Select>
      </Field>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="text-ui font-medium text-fg">{t.images}</div>
          <div className="mt-0.5 text-small text-fg-muted">{t.imagesHint}</div>
        </div>
        <Switch label={t.images} checked={images} onChange={setImages} />
      </div>
      <Field label={t.limits} error={limitsError} hint={t.limitsHint}>
        <LimitInputs model={trimmed} limits={typed} onChange={setTyped} />
      </Field>
    </>
  )
  const p = m.settings.models.provider
  const problem = nameError
    ? p.blockedField(t.name, nameError)
    : callsError
      ? p.blockedField(t.calls, callsError)
      : limitsError && p.blockedField(t.limits, limitsError)
  return { form, fields, problem }
}

function ModelDialog({
  provider: p,
  model,
  taken,
  onClose,
  onSave,
}: {
  provider: Provider
  model: ProviderModel | undefined
  /** The provider's other model names; names are unique per provider. */
  taken: string[]
  onClose(): void
  onSave(fields: ModelFields): Promise<void>
}) {
  const m = useT()
  // The name can be picked from what the API lists and the provider does not serve.
  const { list } = useModelList(apiTypeOf(p), p.baseUrl ?? '', p.apiKey ?? '')
  const listed = list.status === 'listed' ? list.models.filter((m) => !taken.includes(m.name)) : []
  const provider = p.id
  const { form, fields, problem } = useModelForm(provider, apiTypeOf(p), model, taken, listed)
  const [saving, setSaving] = useState(false)
  const save = async () => {
    setSaving(true)
    await onSave(fields)
    setSaving(false)
  }
  return (
    <Dialog
      title={model ? m.settings.models.model.editTitle(modelId(provider, model.name)) : m.settings.models.model.addTitle(provider)}
      closeLabel={m.common.close}
      onClose={onClose}
      footer={
        <>
          <SaveBlocked reason={problem} />
          <Button size="lg" onClick={onClose}>{m.common.cancel}</Button>
          <Button size="lg" variant="primary" disabled={!!problem} loading={saving} onClick={() => void save()}>
            {m.common.save}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">{form}</div>
    </Dialog>
  )
}
