// Token use over the last days: the total and what it is made of, a bar per
// day, and where the tokens went by workspace, by API and by model. The engine
// counts each model call as it runs, so this page only reads.

import type { UsageRow } from '@ollupi/protocol'
import { Button, Badge, Callout, EmptyState, IconButton, Loader, Tabs } from '@ollupi/ui'
import { ChartColumn, ChevronLeft, ChevronRight, RotateCw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { tokensOf, useUsage, type UsageTotals } from '../../domains/usage'
import { useModels } from '../../domains/models'
import { useWorkspaces } from '../../domains/workspaces'
import { useLocale, useT } from '../../i18n'
import { workspaceName } from '../../i18n/format'
import { desktop } from '../../platform/desktop'
import { Page } from '../common/Page'
import { providerOf } from '../common/modelName'

const periods = [
  { id: 'd7', days: 7 },
  { id: 'd30', days: 30 },
] as const

type Period = (typeof periods)[number]['id']

const groups = ['byDay', 'byWorkspace', 'byApi', 'byModel'] as const
type Group = (typeof groups)[number]

export function UsageScreen() {
  const m = useT()
  const t = m.settings.usage
  const page = m.settings.screen.sections.usage
  const [group, setGroup] = useState<Group>('byWorkspace')
  const [period, setPeriod] = useState<Period>('d7')
  const days = periods.find((p) => p.id === period)?.days ?? 7
  const { usage, refresh } = useUsage(days)
  const shown = usage.status === 'ready' && usage.usage.days === days ? usage.usage : undefined
  const workspaces = useWorkspaces((s) => s.list)
  // The APIs config serves now: a row of one no longer listed is still shown,
  // marked, since its tokens were used all the same.
  const served = new Set(useModels((s) => s.list).map((m) => providerOf(m.connection)))

  const workspaceLabel = (id: string) => {
    if (!id) return t.noWorkspace
    const found = workspaces.find((w) => w.id === id)
    return found ? workspaceName(m, found) : t.unknownWorkspace
  }
  const modelLabel = (row: UsageRow) => {
    if (!row.key) return t.unknownModel
    return row.provider ? `${row.provider} · ${row.key}` : row.key
  }
  const apiLabel = (row: UsageRow) => row.key || t.unknownProvider
  // Nothing is marked while the model list has not arrived yet.
  const removed = (api: string | undefined) => (api && served.size > 0 && !served.has(api) ? <Badge>{t.deletedApi}</Badge> : null)

  return (
    <Page
      title={page.label}
      description={page.description}
      actions={
        <div className="flex items-center gap-1" role="group" aria-label={t.period}>
          {periods.map(({ id }) => (
            <Button
              key={id}
              variant={period === id ? 'secondary' : 'ghost'}
              aria-pressed={period === id}
              onClick={() => setPeriod(id)}
              className="px-2.5"
            >
              {t.periods[id]}
            </Button>
          ))}
          <IconButton label={m.common.reload} onClick={refresh}>
            <RotateCw size={14} />
          </IconButton>
        </div>
      }
    >
      {usage.status === 'offline' ? (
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
          <Total totals={shown.totals} days={days} />
          <div className="flex flex-col gap-2">
            <div className="overflow-x-auto border-b border-line px-1 pt-1 pb-2">
              <Tabs<Group> tabs={groups.map((id) => ({ id, label: t[id] }))} label={page.label} value={group} onChange={setGroup} />
            </div>
            <div role="tabpanel" id={`panel-${group}`} aria-labelledby={`tab-${group}`}>
              {group === 'byDay' && <DayChart rows={shown.day} />}
              {group === 'byWorkspace' && (
                <Breakdown rows={shown.workspace} scale={shown.totals.total} label={(row) => workspaceLabel(row.key)} />
              )}
              {group === 'byApi' && (
                <Breakdown rows={shown.provider} scale={shown.totals.total} label={apiLabel} mark={(row) => removed(row.key)} />
              )}
              {group === 'byModel' && (
                <Breakdown rows={shown.model} scale={shown.totals.total} label={modelLabel} mark={(row) => removed(row.provider)} />
              )}
            </div>
          </div>
          <p className="text-small text-fg-muted">{t.note}</p>
        </>
      )}
    </Page>
  )
}

/** Cache reads and writes are already included in the input. */
function Total({ totals, days }: { totals: UsageTotals; days: number }) {
  const m = useT()
  const t = m.settings.usage
  const c = m.conversation.context
  const locale = useLocale((s) => s.locale)
  const uncached = Math.max(0, totals.input - totals.cached - totals.cacheWrite)
  return (
    <div className="flex flex-col gap-1.5 tabular-nums">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="sr-only">{t.total(days)}</span>
        <span className="selectable text-hero text-fg">{totals.total.toLocaleString(locale)}</span>
        <span className="text-ui text-fg-muted">{t.unit}</span>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-ui text-fg-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-sm bg-chart-1" />
          {t.input} {totals.input.toLocaleString(locale)}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-sm bg-chart-2" />
          {c.output} {totals.output.toLocaleString(locale)}
        </span>
      </div>
      {(totals.cached > 0 || totals.cacheWrite > 0) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-small text-fg-muted">
          <span>{c.cachedInput} {totals.cached.toLocaleString(locale)}</span>
          <span>{c.cacheWriteInput} {totals.cacheWrite.toLocaleString(locale)}</span>
          <span>{c.uncachedInput} {uncached.toLocaleString(locale)}</span>
        </div>
      )}
    </div>
  )
}

const PAGE_SIZE = 7

/** The server returns local date keys, oldest first. Compare every page
 * against the same busiest day so paging does not change the scale. */
function DayChart({ rows }: { rows: UsageRow[] }) {
  const t = useT().settings.usage
  const locale = useLocale((s) => s.locale)
  const [page, setPage] = useState(0)
  const end = rows.length - page * PAGE_SIZE
  const shown = rows.slice(Math.max(0, end - PAGE_SIZE), end).reverse()
  const dayLabel = (row: UsageRow) => {
    if (row === rows.at(-1)) return t.today
    return new Date(`${row.key}T00:00:00`).toLocaleDateString(locale, { month: 'short', day: 'numeric' })
  }
  return (
    <div role="group" aria-label={t.chartLabel(rows.length)}>
      <Breakdown rows={shown} scale={Math.max(...rows.map(tokensOf))} label={dayLabel} />
      {rows.length > PAGE_SIZE && (
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="ghost" disabled={page === 0} onClick={() => setPage(page - 1)} icon={<ChevronLeft size={14} />}>
            {t.newer}
          </Button>
          <Button variant="ghost" disabled={end <= PAGE_SIZE} onClick={() => setPage(page + 1)}>
            {t.older}
            <ChevronRight size={14} />
          </Button>
        </div>
      )}
    </div>
  )
}

function Breakdown({
  rows,
  scale,
  label,
  mark,
}: {
  rows: UsageRow[]
  scale: number
  label(row: UsageRow): string
  mark?(row: UsageRow): ReactNode
}) {
  const m = useT()
  const t = m.settings.usage
  const locale = useLocale((s) => s.locale)
  const width = (count: number) => `${Math.min(100, (count / Math.max(1, scale)) * 100)}%`
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-5 py-2 @lg/page:grid-cols-[minmax(0,30%)_minmax(0,1fr)_auto]">
      {rows.map((row) => {
        const tokens = tokensOf(row)
        const name = label(row)
        const detail = `${t.input} ${row.inputTokens.toLocaleString(locale)} · ${m.conversation.context.output} ${row.outputTokens.toLocaleString(locale)} · ${t.calls(row.calls)}`
        return (
          <li key={`${row.provider ?? ''}/${row.key}`} className="col-span-full grid grid-cols-subgrid items-center gap-y-1 text-ui">
            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="min-w-0 truncate text-fg" title={name}>{name}</span>
              {mark?.(row)}
            </span>
            <span className="order-last col-span-full flex h-2 overflow-hidden rounded-sm bg-surface @lg/page:order-none @lg/page:col-span-1" title={detail}>
              <span className="bg-chart-1" style={{ width: width(row.inputTokens) }} />
              <span className="bg-chart-2" style={{ width: width(row.outputTokens) }} />
            </span>
            <span className="selectable text-right font-medium text-fg tabular-nums" title={detail}>
              {tokens === 0 && row.calls > 0 ? t.unreported : tokens.toLocaleString(locale)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
