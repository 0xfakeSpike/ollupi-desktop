// Every thread's scheduled tasks in one place, by workspace. A task sends
// its prompt to its thread on its schedule, like a message from the user
// (queued if the thread is busy). ollupi skips a run while the thread's
// workspace is archived; a subagent thread has no tasks.

import { Page } from '../common/Page'
import { cronSpec, onceAt, scheduleOf } from '@ollupi/core'
import type { CronJobRow, WorkspaceRow } from '@ollupi/protocol'
import { Badge, Button, Dialog, EmptyState, Field, IconButton, Input, ListSkeleton, Select, Switch, Textarea } from '@ollupi/ui'
import { CalendarClock, Pause, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { openThread } from '../../domains/conversation'
import { createJob, deleteJob, setPaused, useCron } from '../../domains/cron'
import { go } from '../../domains/navigation'
import { useThreads } from '../../domains/threads'
import { activeWorkspaces, useWorkspaces } from '../../domains/workspaces'
import { useLocale, useT } from '../../i18n'
import { clock, describeSchedule, monthDay, relativeTime, threadTitle, workspaceCaption } from '../../i18n/format'
import { useFound } from '../common/found'
import { defaultChoice, onceTime, SchedulePicker, type Choice } from './SchedulePicker'
import { Wolf } from '../common/wolf/Wolf'

/** The list shown: every task, or one workspace's (a scratch one's holds
 * those of conversations started in no project). */
const ALL = 'all'

const placeOf = (job: { workspaceId?: string }): string => job.workspaceId ?? ''

export function CronScreen({ found }: { found?: string }) {
  const m = useT()
  const jobs = useCron((s) => s.jobs)
  useFound(found, !!jobs)
  const workspaces = useWorkspaces((s) => s.list)
  const [selected, setPlace] = useState(ALL)
  const place = jobs?.length && workspaces.some((w) => w.id === selected) ? selected : ALL
  const [creating, setCreating] = useState(false)

  const counts = new Map<string, number>()
  for (const job of jobs ?? []) {
    const id = placeOf(job)
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  const places = [
    { id: ALL, label: m.cron.all, detail: jobs?.length },
    ...[...workspaces.filter((w) => w.kind === 'scratch'), ...workspaces.filter((w) => w.kind !== 'scratch')].map((w) => ({ id: w.id, label: workspaceCaption(m, w), detail: counts.get(w.id) })),
  ]
  const shown = (jobs ?? []).filter((j) => place === ALL || placeOf(j) === place).sort(byNextRun)
  // A task sends to an existing thread of an active workspace. Without one
  // there is nothing to schedule, and the form would be a page of fields that
  // cannot be filled in: the page offers a conversation instead.
  const threads = useThreads((s) => s.list)
  const active = activeWorkspaces(workspaces)
  const canCreate = threads.some((t) => !t.parentThreadId && active.some((w) => w.id === t.workspaceId))

  return (
    <Page
      title={m.cron.title}
      actions={canCreate && (
        <Button variant="primary" icon={<Plus size={14} />} onClick={() => setCreating(true)}>
          {m.cron.newTask}
        </Button>
      )}
    >
      {!!jobs?.length && (
        <label className="flex items-center gap-3 text-ui font-medium text-fg-muted">
          {m.cron.scope}
          <Select aria-label={m.cron.scope} className="w-auto min-w-0 max-w-full" value={place} onChange={(e) => setPlace(e.target.value)}>
            {places.filter((p) => p.id === ALL || p.id === place || p.detail).map((p) => (
              <option key={p.id} value={p.id}>{p.label} · {p.detail ?? 0}</option>
            ))}
          </Select>
        </label>
      )}
      {!jobs ? (
        <div role="status" aria-label={m.cron.loading}>
          <ListSkeleton rows={3} row="h-16 rounded-xl" />
        </div>
      ) : shown.length === 0 ? (
        jobs.length > 0 ? (
          <EmptyState icon={<Wolf pose="sit" className="size-16" />} title={m.cron.emptyHere}>
            {m.cron.emptyHereHint}
          </EmptyState>
        ) : (
          <EmptyState
            icon={<Wolf pose="rest" className="size-16" />}
            title={m.cron.empty}
            action={
              canCreate ? undefined : (
                <Button size="sm" onClick={() => go({ kind: 'draft', workspaceId: undefined })}>
                  {m.cron.startOne}
                </Button>
              )
            }
          >
            {canCreate ? m.cron.emptyHint : m.cron.noThreads}
          </EmptyState>
        )
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((j) => (
            <Job key={j.id} job={j} workspace={workspaces.find((w) => w.id === j.workspaceId)} showWorkspace={place === ALL} />
          ))}
        </ul>
      )}
      {canCreate && <NewJob place={place} workspaces={workspaces} open={creating} onClose={() => setCreating(false)} onCreated={(id) => {
        if (place !== ALL && place !== id) setPlace(ALL)
        setCreating(false)
      }} />}
    </Page>
  )
}

/** Soonest first; paused tasks, which have no next run, last. */
function byNextRun(a: CronJobRow, b: CronJobRow): number {
  if (a.paused !== b.paused) return a.paused ? 1 : -1
  return Date.parse(a.nextRunAt) - Date.parse(b.nextRunAt)
}

function Job({ job, workspace, showWorkspace }: { job: CronJobRow; workspace: WorkspaceRow | undefined; showWorkspace: boolean }) {
  const m = useT()
  const locale = useLocale((s) => s.locale)
  const archived = !!workspace?.archivedAt
  // A spec the model wrote in a shape the picker has no words for is shown
  // as written. A yearly task that runs once is said as once.
  const schedule = scheduleOf(job.spec)
  const once = job.times === 1 && schedule?.every === 'year'
  return (
    <li data-found-id={job.id} className="management-card flex items-start gap-3 px-4 py-4">
      <span className={job.paused ? 'grid size-10 shrink-0 place-items-center rounded-lg bg-surface text-fg-muted' : 'grid size-10 shrink-0 place-items-center rounded-lg bg-ink/10 text-ink'}>
        {job.paused ? <Pause size={18} aria-hidden /> : <CalendarClock size={18} aria-hidden />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-ui">
          <span className="selectable text-title wrap-anywhere text-fg">{job.name}</span>
          {schedule ? (
            <span className="rounded-lg bg-surface px-2 py-0.5 text-small font-medium text-fg-muted" title={job.spec}>
              {once ? m.cron.describe.once(monthDay(locale, schedule.month, schedule.date), clock(schedule.hour, schedule.minute)) : describeSchedule(m, locale, schedule)}
            </span>
          ) : (
            <code className="selectable font-mono text-small text-fg-muted">{job.spec}</code>
          )}
          {!once && job.times != null && <span className="text-small text-fg-muted">{m.cron.timesTotal(job.times)}</span>}
          {archived ? <Badge>{m.cron.archived}</Badge> : job.threadArchived && <Badge>{m.cron.threadArchived}</Badge>}
        </div>
        <p className="selectable mt-1.5 line-clamp-2 text-ui text-fg-muted">{job.prompt}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-1.5 text-small text-fg-subtle">
          <span>{m.cron.inThread}</span>
          <button type="button" className="min-w-0 truncate text-fg-muted hover:text-fg hover:underline" onClick={() => void openThread(job.threadId)}>
            {threadTitle(m, { title: job.threadTitle })}
          </button>
          {showWorkspace && workspace && <span className="min-w-0 truncate" title={workspaceCaption(m, workspace)}>· {workspaceCaption(m, workspace)}</span>}
        </div>
        <p className="mt-1 text-small text-fg-muted">
          {job.paused ? m.cron.paused : m.cron.next(relativeTime(m, locale, job.nextRunAt), new Date(job.nextRunAt).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }))}
          {' · '}
          {job.lastRunAt ? m.cron.lastRun(relativeTime(m, locale, job.lastRunAt)) : m.cron.neverRun}
          {job.times != null && job.runs > 0 && ` · ${m.cron.runs(job.runs, job.times)}`}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Switch label={job.paused ? m.cron.resume : m.cron.pause} checked={!job.paused} onChange={(on) => void setPaused(job, !on)} />
        <IconButton
          label={m.cron.delete}
          size="sm"
          onClick={() => {
            if (confirm(m.cron.deleteConfirm(job.name))) void deleteJob(job)
          }}
        >
          <Trash2 size={14} />
        </IconButton>
      </div>
    </li>
  )
}

/** A new task goes to an existing top-level thread of an active workspace:
 * ollupi skips runs in archived workspaces. The workspace is picked first, starting from the
 * selected workspace, then one of its threads; those offered are the ones
 * the sidebar loaded. */
function NewJob({ place, workspaces, open, onClose, onCreated }: { place: string; workspaces: WorkspaceRow[]; open: boolean; onClose(): void; onCreated(workspaceId: string): void }) {
  const m = useT()
  const threads = useThreads((s) => s.list)
  const active = activeWorkspaces(workspaces)
  const eligible = threads.filter((t) => !t.parentThreadId && active.some((w) => w.id === t.workspaceId))
  const spaces = active.map((w) => ({ id: w.id, name: workspaceCaption(m, w) })).filter((s) => eligible.some((t) => placeOf(t) === s.id))
  // A workspace picked here holds until the workspace filter changes.
  const [picked, setPicked] = useState({ place, space: place })
  const space = spaces.find((s) => s.id === (picked.place === place ? picked.space : place)) ?? spaces[0]
  const options = eligible.filter((t) => placeOf(t) === space?.id)
  const [threadId, setThreadId] = useState('')
  const [name, setName] = useState('')
  const [choice, setChoice] = useState<Choice>(defaultChoice)
  const [times, setTimes] = useState('')
  const [prompt, setPrompt] = useState('')
  const [saving, setSaving] = useState(false)
  const target = options.find((t) => t.id === threadId) ?? options[0]
  const count = times.trim() ? Number(times) : undefined
  const ready =
    target &&
    name.trim() &&
    prompt.trim() &&
    (choice.every === 'once' ? onceTime(choice) > new Date() : count === undefined || (Number.isInteger(count) && count >= 1))

  const create = async () => {
    if (!target) return
    setSaving(true)
    const [spec, runs] = choice.every === 'once' ? [cronSpec(onceAt(onceTime(choice))), 1] : [cronSpec(choice), count]
    if (await createJob(target.id, name.trim(), spec, prompt.trim(), runs)) {
      setName('')
      setChoice(defaultChoice)
      setTimes('')
      setPrompt('')
      onCreated(target.workspaceId)
    }
    setSaving(false)
  }

  if (!open) return null
  return (
    <Dialog
      wide
      title={m.cron.newTask}
      closeLabel={m.common.close}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{m.common.cancel}</Button>
          <Button variant="primary" disabled={!ready} loading={saving} onClick={() => void create()}>
            {m.cron.create}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {spaces.length === 0 ? (
          <p className="text-small text-fg-subtle">{m.cron.noThreads}</p>
        ) : (
          <>
            <Field label={m.cron.name} hint={m.cron.nameHint}>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={m.cron.nameExample} />
            </Field>
            <Field label={m.cron.message}>
              <Textarea rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={m.cron.messagePlaceholder} />
            </Field>
            <div className="grid grid-cols-2 items-start gap-4">
              <Field label={m.cron.workspace} hint={m.cron.workspaceHint}>
                <Select value={space?.id} onChange={(e) => setPicked({ place, space: e.target.value })}>
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={m.cron.thread} hint={m.cron.threadHint}>
                <Select value={target?.id} onChange={(e) => setThreadId(e.target.value)}>
                  {options.map((t) => (
                    <option key={t.id} value={t.id}>
                      {threadTitle(m, t)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_10rem] items-start gap-4">
              <Field label={m.cron.schedule} hint={m.cron.scheduleHint}>
                <SchedulePicker value={choice} onChange={setChoice} />
              </Field>
              {choice.every !== 'once' && (
                <Field label={m.cron.times} hint={m.cron.timesHint}>
                  <Input type="number" min={1} step={1} className="w-32 tabular-nums" value={times} onChange={(e) => setTimes(e.target.value)} placeholder={m.cron.timesPlaceholder} />
                </Field>
              )}
            </div>
          </>
        )}
      </div>
    </Dialog>
  )
}
