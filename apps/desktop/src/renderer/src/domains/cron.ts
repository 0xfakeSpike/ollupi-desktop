// Scheduled tasks: messages ollupi sends to a thread on a cron schedule.
// Every thread's tasks are listed once connected (cron/list without a
// thread), and ollupi reports each change after that as cron/changed, with
// the task as it is then: one the model or a cron/* call made, or the
// scheduler moving its next run on. A change can arrive before the list it
// follows, so each is applied when it is newer than the list (seq). The
// cron/* calls below change tasks; their results are not applied here, the
// notification is.

import type { CronChangedNotification, CronJobRow, ThreadRow } from '@ollupi/protocol'
import { create } from 'zustand'
import { gateway } from '../gateway/connection'
import type { Domain } from '../gateway/domain'
import { run } from '../gateway/run'

/** Undefined until the first list arrives. */
export const useCron = create<{ jobs: CronJobRow[] | undefined }>()(() => ({ jobs: undefined }))

/** The commit the list holds: a change at or before it is in it already. */
let snapshotSeq = 0

function applyChange({ id, job, seq }: CronChangedNotification): void {
  if (seq <= snapshotSeq) return
  useCron.setState((s) => {
    if (!s.jobs) return s
    const rest = s.jobs.filter((j) => j.id !== id)
    return { jobs: job ? [...rest, job] : rest }
  })
}

/** A task shows its thread's title, workspace and whether it is archived
 * (when ollupi sends it nothing); those change with the thread, and ollupi
 * says so as thread/changed, not cron/changed. */
function applyThread(thread: ThreadRow): void {
  useCron.setState((s) =>
    s.jobs?.some((j) => j.threadId === thread.id)
      ? { jobs: s.jobs.map((j) => (j.threadId === thread.id ? { ...j, threadTitle: thread.title, workspaceId: thread.workspaceId, threadArchived: !!thread.archivedAt } : j)) }
      : s,
  )
}

export const cronDomain: Domain = {
  bind: (client) => {
    const offs = [
      client.on('cron/changed', applyChange),
      client.on('thread/changed', ({ thread }) => thread && applyThread(thread)),
    ]
    return () => offs.forEach((off) => off())
  },
  sync: async (client) => {
    const { result, newer } = await client.snapshot('cron/list', {}, ['cron/changed'])
    snapshotSeq = result.seq
    useCron.setState({ jobs: result.data })
    newer.forEach((e) => applyChange(e.params))
  },
  disconnect: () => {
    snapshotSeq = 0
    useCron.setState({ jobs: undefined })
  },
}

/** times: how many runs before the task ends; undefined repeats until it
 * is deleted. */
export function createJob(threadId: string, name: string, spec: string, prompt: string, times: number | undefined): Promise<boolean> {
  return run((e) => e.cron.create, async () => {
    await gateway().call('cron/create', { threadId, name, spec, prompt, times })
    return true
  }).then(Boolean)
}

export function setPaused(job: CronJobRow, paused: boolean): Promise<void | undefined> {
  return run((e) => (paused ? e.cron.pause : e.cron.resume), async () => {
    await gateway().call('cron/pause', { threadId: job.threadId, name: job.name, paused })
  })
}

export function deleteJob(job: CronJobRow): Promise<void | undefined> {
  return run((e) => e.cron.delete, async () => {
    await gateway().call('cron/delete', { threadId: job.threadId, name: job.name })
  })
}
