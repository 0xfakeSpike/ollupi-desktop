// Decisions belong to the request that delivered them. No arriving card
// takes focus or moves the reading position. The explicit jump to pending
// requests uses data-default and lands on decline for full access.
import { approvalCallOf, createsFile, isReadCall, preparedOf } from '@ollupi/core'
import type { Decision, ThreadRow } from '@ollupi/protocol'
import { Button, cn } from '@ollupi/ui'
import { ChevronDown, ShieldQuestion } from 'lucide-react'
import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { useTimeline } from '../../domains/conversation'
import { defaultEnvironment, useEnvironments } from '../../domains/environments'
import type { PendingRequest } from '../../domains/requests'
import { useThreadRow } from '../../domains/threads'
import { useWorkspace } from '../../domains/workspaces'
import { useConnection } from '../../gateway/connection'
import { useT, type Messages } from '../../i18n'
import { useCurrentTimeline } from '../conversation/CurrentTimeline'
import { useTimelineMessages } from '../conversation/timelineMessages'
import { viewOf } from '../conversation/tools'
import { argumentsApproval } from '../conversation/tools/CallRow'
import { ApprovalDiff } from './ApprovalDiff'

type Approval = Extract<PendingRequest, { kind: 'approval' }>

export function ApprovalCard({ request }: { request: Approval }) {
  return <ApprovalPrompt key={request.params.approvalId} request={request} />
}

function ApprovalPrompt({ request }: { request: Approval }) {
  const m = useT()
  const words = useTimelineMessages()
  const titleId = useId()
  const p = request.params
  const call = useMemo(() => approvalCallOf(p), [p])
  const { approval } = viewOf(call)
  const exec = preparedOf(p.preparedExecution)
  const fullAccess = !!(exec?.escalated || p.escalated)
  const loaded = useTimeline(p.threadId)?.thread
  const row = useThreadRow(p.threadId)
  const thread = loaded ?? row
  // An unloaded subagent still shares its parent's workspace.
  const current = useCurrentTimeline()?.thread
  const workspace = useWorkspace(thread?.workspaceId ?? current?.workspaceId)
  const environmentId = thread?.environmentId ?? workspace?.environmentId ?? current?.environmentId
  const environment = useEnvironments(({ list }) =>
    environmentId ? list.find((e) => e.id === environmentId) : current || thread ? defaultEnvironment(list) : undefined,
  )
  const connected = useConnection((s) => s.gateway === 'connected')
  const rules = p.suggestedRules ?? []
  const permits = (decision: Decision) => p.availableDecisions.includes(decision)
  const session = !fullAccess && permits('acceptForSession')
  const always = permits('acceptAlways')
  const [details, setDetails] = useState(false)
  const [confirm, setConfirm] = useState<'accept' | 'acceptAlways'>()
  const answer = (decision: Decision) => {
    if (!connected || !permits(decision)) return
    if (fullAccess && (decision === 'accept' || decision === 'acceptAlways') && confirm !== decision) {
      setConfirm(decision)
      return
    }
    request.respond(decision)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    if (confirm) setConfirm(undefined)
    else answer('decline')
  }
  const subject = approval.subject?.(call)
  const consequence = fullAccess ? words.fullAccess
    : call.kind === 'file' && !createsFile(call.change) ? words.editsOne
    : call.kind !== 'command' ? approval.consequence?.(m, call) : undefined
  const title = fullAccess && call.kind === 'command' ? m.requests.approval.commandFullAccess : approval.title(m, call, p)
  const place = [workspace?.name, environment?.name ?? environmentId].filter(Boolean).join(' · ')

  return (
    <section
      aria-labelledby={titleId}
      data-pending-request
      onKeyDown={onKeyDown}
      className={cn('min-w-0 rounded-xl border bg-canvas', fullAccess ? 'border-danger' : 'border-line-strong')}
    >
      <div className="flex min-w-0 flex-col gap-2 px-4 py-3 text-ui text-fg">
        {call.kind === 'file' ? (
          <ApprovalDiff change={call.change} itemId={p.itemId} />
        ) : (
          <>
            {subject && <pre className="selectable overflow-x-auto font-mono text-ui whitespace-pre-wrap [overflow-wrap:anywhere]">{subject}</pre>}
            {p.content && !approval.showsContent && <p className="selectable break-all whitespace-pre-wrap">{p.content}</p>}
            {isReadCall(call) ? <argumentsApproval.Body params={p} /> : <approval.Body call={call} params={p} />}
          </>
        )}
        {place && <p className="selectable text-small break-words text-fg-muted">{place}</p>}
        {consequence && <p className={fullAccess ? 'text-danger' : 'text-fg-muted'}>{consequence}</p>}
        {p.reason && <p className="selectable break-words whitespace-pre-wrap text-fg-muted">{p.reason}</p>}
        {exec?.justification && exec.justification !== p.reason && <p className="selectable break-words whitespace-pre-wrap text-fg-muted">{exec.justification}</p>}
        {(always || session) && !confirm && (
          <button
            type="button"
            aria-expanded={details}
            onClick={() => setDetails(!details)}
            className="flex items-center gap-1 self-start rounded-sm text-small text-fg-muted hover:text-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
          >
            {details ? m.requests.approval.hideDetails : words.morePermissions}
            <ChevronDown size={14} aria-hidden className={cn(details && 'rotate-180')} />
          </button>
        )}
        {details && !confirm && session && (
          <Button disabled={!connected} className="self-start" onClick={() => answer('acceptForSession')}>{m.requests.approval.decisions.acceptForSession}</Button>
        )}
        {details && always && (!confirm || confirm === 'acceptAlways') && (
          <div className="flex flex-col items-start gap-2">
            {rules.length > 0 && (
              <span className="flex flex-wrap items-center gap-1 text-small text-fg-muted">
                {fullAccess ? m.requests.approval.alwaysAddsEscalate : m.requests.approval.alwaysAdds}
                {rules.map((r) => <code key={r} className="selectable rounded-sm bg-surface px-1.5 py-0.5 font-mono break-all">{r}</code>)}
              </span>
            )}
            <Button disabled={!connected || !!confirm} className="h-auto max-w-full py-1.5 break-all whitespace-normal" onClick={() => answer('acceptAlways')}>
              {alwaysLabel(m, thread, workspace?.name, fullAccess)}
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 rounded-b-xl border-t border-line bg-ground py-2.5 pr-3 pl-4">
        <h3 id={titleId} className={cn('mr-auto flex min-w-0 items-center gap-1.5 text-ui font-medium break-all', fullAccess ? 'text-danger' : 'text-warning')}>
          <ShieldQuestion size={15} className="shrink-0" aria-hidden />
          {title}
        </h3>
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5">
          {confirm ? (
            <>
              <Button variant="ghost" data-default onClick={() => setConfirm(undefined)}>{m.common.cancel}</Button>
              <Button key="confirm" disabled={!connected} variant="danger" onClick={() => answer(confirm)}>
                {confirm === 'acceptAlways' ? words.confirmAlways : words.confirm}
              </Button>
            </>
          ) : (
            <>
              {permits('decline') && (
                <Button variant="ghost" disabled={!connected} data-default={fullAccess || !permits('accept') || undefined} onClick={() => answer('decline')}>
                  {words.decline}
                </Button>
              )}
              {permits('accept') && (
                <Button variant={fullAccess ? 'danger' : 'primary'} disabled={!connected} data-default={!fullAccess || undefined} onClick={() => answer('accept')}>
                  {fullAccess ? m.requests.approval.allowFullAccess : words.allowOnce}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )
}

/** Whether the person is writing somewhere, which a card arriving must not
 * take them from: a field with the focus and something in it. The message
 * box keeps the focus after sending, empty, and that is no writing. */
export function typing(): boolean {
  const el = document.activeElement
  if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type !== 'checkbox' && el.type !== 'radio')) return el.value.trim() !== ''
  return el instanceof HTMLElement && el.isContentEditable && !!el.textContent?.trim()
}

/** Where ollupi saves the rules (agent.allowAlways): the thread's
 * workspace, which a subagent shares with its parent; without one, the
 * thread's own settings, a subagent's being its parent's. */
function alwaysLabel(m: Messages, thread: ThreadRow | undefined, workspace: string | undefined, escalated: boolean): string {
  const t = escalated ? m.requests.approval.escalate : m.requests.approval
  if (workspace) return t.alwaysIn(workspace)
  return thread?.parentThreadId ? t.alwaysInParent : t.alwaysInThread
}
