// Token use over the last days: the total and what it is made of, a bar per
// day, and where the tokens went by workspace, by API and by model. The engine
// counts each model call as it runs, so this page only reads.

import { formatTokens } from '@ollupi/core'
import type { UsageRow } from '@ollupi/protocol'
import { Button, Badge, Callout, cn, EmptyState, IconButton, Input, Loader, Tabs } from '@ollupi/ui'
import { ChartColumn, RotateCw } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { dayKey, selectedRange, tokensOf, usageRange, useUsage, type UsagePeriod, type UsageTotals } from '../../domains/usage'
import { useModels } from '../../domains/models'
import { useWorkspaces } from '../../domains/workspaces'
import { useLocale, useT } from '../../i18n'
import { workspaceCaption } from '../../i18n/format'
import { desktop } from '../../platform/desktop'
import { providerOf } from '../common/modelName'

const periods: UsagePeriod[] = ['today', 'd7', 'd30', 'month', 'custom']

export function UsageSection() {
  const m = useT()
  const t = m.settings.usage
  const [group, setGroup] = useState<'workspace' | 'model' | 'provider'>('workspace')
  const [period, setPeriod] = useState<UsagePeriod>('d7')
  const today = dayKey(new Date())
  const [start, setStart] = useState(() => usageRange(7).keys[0]!)
  const [end, setEnd] = useState(today)
  const range = useMemo(() => selectedRange(period, start, end, new Date(today + 'T12:00:00')), [period, start, end, today])
  const { usage, refresh } = useUsage(range)
  const shown = usage.status === 'ready' && usage.usage.day[0]?.key === range?.keys[0]
    && usage.usage.day.at(-1)?.key === range?.keys.at(-1) ? usage.usage : undefined
  const workspaces = useWorkspaces((s) => s.list)
  // The APIs config serves now: a row of one no longer listed is still shown,
  // marked, since its tokens were used all the same.
  const served = new Set(useModels((s) => s.list).map((m) => providerOf(m.connection)))

  const workspaceLabel = (id: string) => {
    if (!id) return t.noWorkspace
    const found = workspaces.find((w) => w.id === id)
    return found ? workspaceCaption(m, found) : t.unknownWorkspace
  }
  const modelLabel = (row: UsageRow) => {
    if (!row.key) return t.unknownModel
    return row.provider ? `${row.provider} · ${row.key}` : row.key
  }
  const apiLabel = (row: UsageRow) => row.key || t.unknownProvider
  // Nothing is marked while the model list has not arrived yet.
  const removed = (api: string | undefined) => (api && served.size > 0 && !served.has(api) ? <Badge>{t.deletedApi}</Badge> : null)

  return (
    <div className="@container/usage flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs<UsagePeriod>
          label={t.period}
          tabs={periods.map((id) => ({ id, label: t.periods[id] }))}
          value={period}
          onChange={setPeriod}
        />
        <IconButton label={m.common.reload} onClick={refresh}>
          <RotateCw size={14} />
        </IconButton>
      </div>
      {period === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 text-small text-fg-muted">
          <label className="flex items-center gap-2">
            {t.startDate}
            <Input type="date" className="w-auto" value={start} max={today} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="flex items-center gap-2">
            {t.endDate}
            <Input type="date" className="w-auto" value={end} min={start} max={today} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
      )}
      {!range ? (
        <Callout tone="warning">{t.invalidDates}</Callout>
      ) : usage.status === 'offline' ? (
        <Callout tone="warning">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 flex-1">{t.offline}</span>
            <Button size="sm" onClick={() => void desktop.backend.restart()}>
              {m.common.restartBackend}
            </Button>
          </div>
        </Callout>
      ) : usage.status === 'failed' ? (
        <Callout tone="danger">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 flex-1">{t.failed(usage.error)}</span>
            <Button size="sm" onClick={refresh}>
              {t.retry}
            </Button>
          </div>
        </Callout>
      ) : !shown ? (
        <Loader label={t.loading} />
      ) : shown.provider.length === 0 ? (
        <EmptyState icon={<ChartColumn size={20} />} title={t.empty.title}>
          {t.empty.hint}
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 @2xl/usage:grid-cols-[minmax(260px,2fr)_minmax(0,3fr)]">
            <Total totals={shown.totals} label={period === 'custom' ? `${start} – ${end}` : t.periods[period]} />
            <section className="management-card flex min-w-0 flex-col justify-between gap-5 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-title">{t.byDay}</h2>
                <div className="flex gap-4 text-small text-fg-muted">
                  <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-chart-1" />{t.input}</span>
                  <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-chart-2" />{m.conversation.context.output}</span>
                </div>
              </div>
              <DayChart rows={shown.day} />
            </section>
          </div>
          <section className="management-card flex flex-col gap-4 p-5">
            <Tabs<typeof group>
              label={t.breakdown}
              tabs={[{ id: 'workspace', label: t.byWorkspace }, { id: 'model', label: t.byModel }, { id: 'provider', label: t.byApi }]}
              value={group}
              onChange={setGroup}
            />
            <div role="tabpanel" id={`panel-${group}`} aria-labelledby={`tab-${group}`}>
              {group === 'workspace' && <Breakdown rows={shown.workspace} label={(row) => workspaceLabel(row.key)} />}
              {group === 'provider' && <Breakdown rows={shown.provider} label={apiLabel} mark={(row) => removed(row.key)} />}
              {group === 'model' && <Breakdown rows={shown.model} label={modelLabel} mark={(row) => removed(row.provider)} />}
            </div>
          </section>
          <p className="text-small text-fg-subtle">{t.note}</p>
        </>
      )}
    </div>
  )
}

/** The tokens a call sends and gets back, as the parts of one total: the
 * cached input first in a lighter step of the input's colour, then what the
 * call wrote to the cache, the rest of the input, and the output. */
function Total({ totals, label }: { totals: UsageTotals; label: string }) {
  const m = useT()
  const t = m.settings.usage
  const c = m.conversation.context
  const parts = [
    { key: 'cached', label: c.cachedInput, tokens: totals.cached, color: 'bg-chart-1/45' },
    { key: 'cacheWrite', label: c.cacheWriteInput, tokens: totals.cacheWrite, color: 'bg-chart-1/70' },
    { key: 'uncached', label: c.uncachedInput, tokens: Math.max(0, totals.input - totals.cached - totals.cacheWrite), color: 'bg-chart-1' },
    { key: 'output', label: c.output, tokens: totals.output, color: 'bg-chart-2' },
  ].filter((p) => p.tokens > 0)
  return (
    <div className="management-card flex min-w-0 flex-col gap-3 p-5">
      <div className="flex flex-col gap-1">
        <span className="text-ui font-medium text-fg-muted">{label}</span>
        <span className="flex items-baseline gap-1.5">
          <span className="text-hero text-fg tabular-nums" title={String(totals.total)}>{formatTokens(totals.total)}</span>
          <span className="text-small text-fg-subtle">{t.unit}</span>
        </span>
      </div>
      <div
        className="flex h-2 gap-0.5"
        role="img"
        aria-label={parts.map((p) => `${p.label} ${formatTokens(p.tokens)}`).join(', ')}
      >
        {parts.map((p) => (
          <div
            key={p.key}
            title={`${p.label} · ${formatTokens(p.tokens)}`}
            className={cn('min-w-0.5 rounded-sm', p.color)}
            style={{ width: `${(p.tokens / totals.total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="flex flex-col gap-1.5 text-small">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span className={cn('size-2.5 shrink-0 rounded-sm', p.color)} />
            <span className="text-fg-muted">{p.label}</span>
            <span className="ml-auto font-medium text-fg tabular-nums" title={String(p.tokens)}>{formatTokens(p.tokens)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One bar per day, its height the day against the busiest day in the
 * period, split into input below and output above. */
function DayChart({ rows }: { rows: UsageRow[] }) {
  const t = useT().settings.usage
  const locale = useLocale((s) => s.locale)
  const busiest = rows.reduce((n, row) => Math.max(n, tokensOf(row)), 1)
  // Always leave room for the first and last dates, including short custom ranges.
  const step = rows.length <= 7 ? 1 : Math.min(5, Math.ceil(rows.length / 6))
  const today = dayKey(new Date())
  const last = rows.length - 1
  const dayOf = (key: string) => {
    const [y, m, d] = key.split('-').map(Number)
    return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1)
  }
  return (
    <div className="relative" role="img" aria-label={t.chartLabel(rows.length)}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-36">
        <div className="flex items-start justify-end border-t border-dashed border-line pt-0.5">
          <span className="text-caption text-fg-subtle tabular-nums">{formatTokens(busiest)}</span>
        </div>
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-line/60" />
        <div className="absolute inset-x-0 bottom-0 border-b border-line" />
      </div>
      <div className="relative flex items-end gap-1 overflow-x-auto [scrollbar-width:thin]">
        {rows.map((row, i) => {
          const total = tokensOf(row)
          const height = (total / busiest) * 100
          const day = dayOf(row.key)
          const named = row.key === today ? t.today : null
          const detail = `${day.toLocaleDateString(locale, { dateStyle: 'medium' })} · ${formatTokens(total)} (${t.input} ${formatTokens(row.inputTokens)} / ${formatTokens(row.outputTokens)})`
          return (
            <div key={row.key} className={cn('flex flex-1 flex-col items-center gap-2 first:ml-4 last:mr-4', rows.length > 31 ? 'min-w-2' : 'min-w-1')}>
              <div
                className="flex h-36 w-full max-w-9 flex-col justify-end rounded-t-md transition-colors duration-160 ease-standard hover:bg-hover"
                title={detail}
              >
                {total > 0 && (
                  <div className="flex min-h-1 w-full flex-col overflow-hidden rounded-t-md transition-[height] duration-200 ease-standard" style={{ height: `${height}%` }}>
                    <div className="min-h-0 bg-chart-2" style={{ flexGrow: row.outputTokens }} />
                    <div className="min-h-0 bg-chart-1" style={{ flexGrow: row.inputTokens }} />
                  </div>
                )}
              </div>
              <span className="h-4 text-caption whitespace-nowrap text-fg-subtle tabular-nums">
                {named ?? ((i % step === 0 && last - i >= step) || i === last ? day.toLocaleDateString(locale, { month: 'numeric', day: 'numeric' }) : '')}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Rows of a grouping, busiest first: its name, the tokens, and a bar split
 * into input and output, each row against the busiest one. A row whose calls
 * reported no tokens says so instead of a zero; mark adds what belongs beside
 * the name. */
function Breakdown({ rows, label, mark }: { rows: UsageRow[]; label: (row: UsageRow) => string; mark?: (row: UsageRow) => ReactNode }) {
  const t = useT().settings.usage
  const busiest = rows.reduce((n, row) => Math.max(n, tokensOf(row)), 1)
  return (
    <ul className="flex flex-col divide-y divide-line">
      {rows.map((row) => {
        const tokens = tokensOf(row)
        const name = label(row)
        return (
          <li key={`${row.provider ?? ''}/${row.key}`} className="flex flex-col gap-2 py-3 first:pt-1 last:pb-1">
            <div className="flex items-baseline justify-between gap-4">
              <span className="flex min-w-0 items-baseline gap-1.5">
                <span className="min-w-0 truncate text-ui text-fg" title={name}>
                  {name}
                </span>
                {mark?.(row)}
              </span>
              <span className="flex shrink-0 items-center gap-4 text-ui font-semibold text-fg tabular-nums" title={String(tokens)}>
                <span className="text-small font-normal text-fg-subtle">{t.calls(row.calls)}</span>
                {tokens === 0 && row.calls > 0 ? t.unreported : formatTokens(tokens)}
              </span>
            </div>
            <div className="flex h-1.5 overflow-hidden rounded-full bg-surface">
              <div className="bg-chart-1" style={{ width: `${(row.inputTokens / busiest) * 100}%` }} />
              <div className="bg-chart-2" style={{ width: `${(row.outputTokens / busiest) * 100}%` }} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
