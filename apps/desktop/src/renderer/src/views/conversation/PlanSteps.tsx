// Inline plans show the original snapshot. The tasks panel also has the
// turn's launches and reports, matched to steps by their stable IDs.
import type { turnTasks } from '@ollupi/core'
import type { Plan } from '@ollupi/protocol'
import { cn } from '@ollupi/ui'
import { ArrowUpRight, Circle, CircleCheck, CircleDot } from 'lucide-react'
import { openThread } from '../../domains/conversation'
import { useT } from '../../i18n'

const icons = { pending: Circle, in_progress: CircleDot, completed: CircleCheck }

export function PlanSteps({ plan, tasks }: { plan: Plan; tasks?: ReturnType<typeof turnTasks> }) {
  const m = useT()
  const labels = m.conversation.tasks.status
  const shared = plan.plan.some((s) => s.owner && s.owner !== 'main')
  return (
    <>
      {plan.explanation && <p className="selectable text-ui text-fg-muted">{plan.explanation}</p>}
      <ol className={cn('flex flex-col', shared ? 'gap-3' : 'gap-2')}>
        {plan.plan.map((s, i) => {
          const owner = s.owner && s.owner !== 'main' ? s.owner : undefined
          const assignment = s.id ? tasks?.assigned.get(s.id) : undefined
          const threadId = assignment?.threadId
          const active = assignment?.status === 'pending' || s.status === 'in_progress'
          const done = s.status === 'completed'
          const Icon = assignment?.status === 'pending' ? CircleDot : icons[s.status]
          return (
            <li key={i} className="flex items-start gap-2.5 text-ui">
              <Icon
                size={14}
                className={cn(
                  'mt-0.5 shrink-0',
                  active ? 'text-ink' : done ? 'text-fg-subtle' : 'text-fg-muted/70',
                )}
              />
              <div className="min-w-0 flex-1 wrap-anywhere">
                {threadId ? (
                  <button className="text-left text-ink hover:underline" title={m.conversation.tool.openSubagent} onClick={() => void openThread(threadId)}>
                    {s.step} <ArrowUpRight size={14} className="inline" />
                  </button>
                ) : (
                  <span
                    className={cn(
                      'selectable',
                      active ? 'font-medium text-fg' : done ? 'text-fg-subtle' : 'text-fg-muted',
                    )}
                  >
                    {s.step}
                  </span>
                )}
                {shared && (
                  <div className="flex flex-wrap justify-between gap-x-2 text-small text-fg-muted">
                    <span>{owner ? m.skills.agents[`${owner}-sub-agent`].name : m.skills.agents.main.name}</span>
                    {assignment && <span className={assignment.status === 'failed' ? 'text-danger' : undefined}>{labels[assignment.status]}</span>}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </>
  )
}
