// A turn's process (core's layoutTurn): the steps the agent took between
// the person's words and its answer. While the turn runs they are shown as
// they happen. Once it has ended they fold into one line that says what was
// done (packages/ui/DESIGN.md §3.1, the process summary), unless there
// is no answer to read in their place; opening it, or a search landing in
// it, keeps it open.

import { callOf, groupReads, summarizeProcess, waitsForAnswer, waitsForApproval, type ProcessSummary } from '@ollupi/core'
import type { ItemRow } from '@ollupi/protocol'
import { ProcessRow } from '@ollupi/ui'
import { useLayoutEffect, useMemo, useState } from 'react'
import { useNavigation } from '../../domains/navigation'
import { useT, type Messages } from '../../i18n'
import { duration } from '../../i18n/format'
import { ItemView } from './items/ItemView'
import { AgentMessage } from './items/Messages'
import { ReadsRow } from './tools/ReadsRow'
import { viewOf } from './tools'

export function Process({ items, ended, endedAt }: { items: ItemRow[]; ended: boolean; answered?: boolean; endedAt: string | undefined }) {
  const m = useT()
  const [chosen, setChosen] = useState<boolean>()
  const visible = useMemo(
    () =>
      items.filter(
        (i) =>
          !(
            i.type === 'toolCall' &&
            i.server === 'plan' &&
            i.tool === 'update_plan' &&
            i.status === 'completed' &&
            !waitsForApproval(i) &&
            !waitsForAnswer(i)
          ),
      ),
    [items],
  )
  const focused = useNavigation((s) => !!s.focus && visible.some((i) => i.id === s.focus!.itemId))
  // A search led here: the item must be on screen for it to be shown, and
  // stays so once the focus is spent.
  useLayoutEffect(() => {
    if (focused) setChosen(true)
  }, [focused])
  if (visible.length === 0) return null
  const steps = <Steps items={visible} />
  // What waits on the person is never folded away.
  if (visible.some((i) => waitsForApproval(i) || waitsForAnswer(i))) return steps
  const failed = failures(m, visible)
  const s = summarizeProcess(visible)
  const summary = summaryLine(m, s, endedAt)
  return (
    <ProcessRow
      // Failures read as part of what was done (DESIGN.md 3.1), not apart at the row's end.
      title={
        <>
          <span className={ended ? undefined : 'shimmer'}>{ended ? summary : s.commands || s.reads || s.searches || s.filesChanged || s.tools || s.subagents || s.handoffs || s.followups ? summary : m.conversation.items.thinking}</span>
          {failed > 0 && <span className="text-danger">{m.conversation.process.separator}{m.conversation.process.failed(failed)}</span>}
        </>
      }
      open={focused || (chosen ?? false)}
      onOpenChange={setChosen}
    >
      {steps}
    </ProcessRow>
  )
}

function Steps({ items }: { items: ItemRow[] }) {
  const shown = useMemo(() => groupReads(items), [items])
  return (
    <div className="flex flex-col gap-3">
      {shown.map((g) =>
        g.kind === 'reads' ? (
          <ReadsRow key={g.items[0]!.id} group={g} />
        ) : (
          // Takes no box, so the gap stays; a search finds the item by it.
          <div key={g.item.id} data-item-id={g.item.id} className="contents">
            {g.item.type === 'agentMessage' ? <AgentMessage item={g.item} quiet /> : <ItemView item={g.item} />}
          </div>
        ),
      )}
    </div>
  )
}

/** "Looked at 9 files, changed 1 file": what was done, in the person's
 * words, the kinds they care about first. Times, line counts and models are
 * one step further, on the turn's hover line and in the steps themselves. */
function summaryLine(m: Messages, s: ProcessSummary, endedAt: string | undefined): string {
  const p = m.conversation.process
  const done = [
    // What the hub did for the user comes before how it looked around.
    s.handoffs > 0 && p.handoffs(s.handoffs),
    s.reads > 0 && p.reads(s.reads),
    s.searches > 0 && p.searches(s.searches),
    s.filesChanged > 0 && p.filesChanged(s.filesChanged),
    s.commands > 0 && p.commands(s.commands),
    s.tools > 0 && p.tools(s.tools),
    s.subagents > 0 && p.subagents(s.subagents),
    s.followups > 0 && p.followups(s.followups),
  ].filter(Boolean)
  return done.length ? done.join(p.separator) : p.worked(duration(m, s.startedAt, s.completedAt ?? endedAt))
}

/** The steps that failed, as their own rows say: a call by its view's
 * rule (a command by its exit), an error always. */
function failures(m: Messages, items: ItemRow[]): number {
  return items.filter((i) => {
    if (i.type === 'error') return true
    if (i.type !== 'toolCall') return false
    const call = callOf(i)
    return !!viewOf(call).failure(m, call, i)
  }).length
}
