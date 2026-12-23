// A turn's process (core's layoutTurn): the steps the agent took between
// the person's words and its answer. Completed steps fold into one line.
// Keep live calls and their questions visible, and reveal a search hit
// even if it is in a batch of reads.

import { callOf, groupReads, summarizeProcess, type ProcessSummary } from '@ollupi/core'
import type { ItemRow } from '@ollupi/protocol'
import { ProcessRow } from '@ollupi/ui'
import { Files } from 'lucide-react'
import { useLayoutEffect, useMemo, useState } from 'react'
import { useNavigation } from '../../domains/navigation'
import { useT, type Messages } from '../../i18n'
import { duration } from '../../i18n/format'
import { ItemView } from './items/ItemView'
import { AgentMessage } from './items/Messages'
import { ReadsRow } from './tools/ReadsRow'
import { viewOf } from './tools'

export function Process({ items, ended, answered, endedAt }: { items: ItemRow[]; ended: boolean; answered: boolean; endedAt: string | undefined }) {
  // The last step gives a running turn its current activity. A child or
  // background task can ask for input even after its launch has completed.
  const firstLive = items.findIndex((i) => i.status === 'pending' || i.status === 'inProgress' || (!ended && (i.childThreadId || i.taskId)))
  // A response can introduce its own tool request. Its explanation is
  // part of the decision, so keep it visible with the pending call.
  const live = items[firstLive]
  const cut = live ? firstLive : ended ? items.length : items.length - 1
  const past = items.slice(0, cut)
  const intro = live?.type === 'toolCall' && live.responseId && (live.approval || live.input)
    ? past.findLast((i) => i.type === 'agentMessage' && i.responseId === live.responseId && i.text)
    : undefined
  const folded = intro ? past.filter((i) => i !== intro) : past
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {intro && <div data-item-id={intro.id} className="contents"><AgentMessage item={intro} /></div>}
      {folded.length > 0 && <PastSteps items={folded} answered={!ended || answered} endedAt={endedAt} />}
      {cut < items.length && <Steps items={items.slice(cut)} />}
    </div>
  )
}

function PastSteps({ items, answered, endedAt }: { items: ItemRow[]; answered: boolean; endedAt: string | undefined }) {
  const m = useT()
  const [chosen, setChosen] = useState<boolean>()
  const focused = useNavigation((s) => !!s.focus && items.some((i) => i.id === s.focus!.itemId))
  // A search led here: the item must be on screen for it to be shown, and
  // stays so once the focus is spent.
  useLayoutEffect(() => {
    if (focused) setChosen(true)
  }, [focused])
  const failed = failures(m, items)
  const s = summarizeProcess(items)
  return (
    <ProcessRow
      quiet
      // Failures read as part of what was done (DESIGN.md 3.1), not apart at the row's end.
      title={
        <span className="flex items-center gap-1.5">
          {s.reads > 0 && <Files size={14} className="shrink-0" aria-hidden />}
          {summaryLine(m, s, endedAt)}
        </span>
      }
      badge={failed > 0 && <span className="shrink-0 text-danger">{m.conversation.process.failed(failed)}</span>}
      open={focused || (chosen ?? (!answered || failed > 0))}
      onOpenChange={setChosen}
    >
      <Steps items={items} />
    </ProcessRow>
  )
}

function Steps({ items }: { items: ItemRow[] }) {
  const focus = useNavigation((s) => s.focus?.itemId)
  const [revealed, setRevealed] = useState<string>()
  useLayoutEffect(() => {
    if (focus && items.some((i) => i.id === focus)) setRevealed(focus)
  }, [focus, items])
  const shown = useMemo(() => groupReads(items).flatMap((g) =>
    g.kind === 'reads' && g.items.some((i) => i.id === (focus ?? revealed))
      ? g.items.map((item) => ({ kind: 'item' as const, item }))
      : [g],
  ), [items, focus, revealed])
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
