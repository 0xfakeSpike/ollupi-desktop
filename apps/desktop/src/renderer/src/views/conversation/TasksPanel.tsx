import { turnTasks, type Timeline } from '@ollupi/core'
import { ArrowUpRight } from 'lucide-react'
import { openThread } from '../../domains/conversation'
import { useLocale, useT } from '../../i18n'
import { relativeTime } from '../../i18n/format'
import { PlanSteps } from './PlanSteps'
import { SidePanel } from './SidePanel'

export function TasksPanel({ timeline }: { timeline: Timeline | undefined }) {
  const m = useT()
  const t = m.conversation.tasks
  const locale = useLocale((s) => s.locale)
  const tasks = timeline && turnTasks(timeline)
  const current = tasks?.current
  const delegated = tasks?.delegated ?? []
  const steps = current?.plan.plan ?? []
  const at = current && (current.item.completedAt ?? current.item.startedAt)

  return (
    <SidePanel panel="tasks" title={t.title} closeLabel={t.close}>
      <div className="flex flex-col gap-4">
        {tasks?.historical && <p className="text-small text-fg-muted">{t.previous}</p>}
        {current && (
          <section className="flex flex-col gap-2">
            {tasks.beforeSteer && <h3 className="text-ui font-medium">{t.beforeSteer}</h3>}
            <div className="flex flex-wrap justify-between gap-2 text-small text-fg-muted">
              <span className="tabular-nums">{t.done(steps.filter((s) => s.status === 'completed').length, steps.length)}</span>
              {at && <span title={new Date(at).toLocaleString(locale)}>{t.updated(relativeTime(m, locale, at))}</span>}
            </div>
            <PlanSteps plan={current.plan} tasks={tasks} />
          </section>
        )}
        {delegated.length > 0 && (
          <section>
            <h3 className="mb-1 text-ui font-medium">{t.delegated}</h3>
            <ul>
              {delegated.map((task) => (
                <li key={task.id}>
                  <button
                    className="-mx-2 flex w-full items-start gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-surface"
                    title={m.conversation.tool.openSubagent}
                    onClick={() => void openThread(task.threadId)}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-ui wrap-anywhere text-ink">{task.title || m.conversation.screen.subagent}</span>
                      <span className="flex flex-wrap justify-between gap-x-2 text-small text-fg-muted">
                        <span>{task.role ? m.skills.agents[task.role].name : m.conversation.screen.subagent}</span>
                        <span className={task.status === 'failed' ? 'text-danger' : undefined}>{t.status[task.status]}</span>
                      </span>
                    </span>
                    <ArrowUpRight size={14} className="mt-1 shrink-0 text-ink" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {timeline?.hasMore ? (
          <p className="text-small text-fg-subtle">{t.partial}</p>
        ) : !current && !delegated.length && (
          <p className="text-small text-fg-subtle">{t.empty}</p>
        )}
      </div>
    </SidePanel>
  )
}
