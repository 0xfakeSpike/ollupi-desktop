// A presentation-only fold. A conversation keeps the environment it
// started in. Never compare across conversations, or infer that a check
// passed from an exit code or the wording of the reply.
import { answerOf, callOf, type TurnGroup } from '@ollupi/core'
import type { ItemRow } from '@ollupi/protocol'

/** The first message of a scheduled turn is its instruction. Never hide
 * a later message, a sender, or a file under the instruction toggle. */
export function instructionOf({ turn, items }: TurnGroup): ItemRow | undefined {
  const first = items[0]
  if (!turn.cronJobId || first?.type !== 'userMessage' || !first.text?.trim()) return
  if (first.status !== 'completed' || first.error || first.sentByThreadId || first.fromRadar || first.attachments?.length) return
  if (items.some((item) => item !== first && item.type === 'userMessage')) return
  return first
}

function completeRead(item: ItemRow): boolean {
  if (item.server || item.preparedExecution || item.client) return false
  const call = callOf(item)
  if (call.kind === 'read') {
    const out = call.output
    return !!out && !out.binary && !out.totalLinesAtLeast && typeof out.text === 'string' && out.startLine === 1 && out.endLine === out.totalLines
  }
  if (call.kind === 'glob' || call.kind === 'grep') return !!call.output && !call.output.truncated && !call.output.skipped
  return false
}

function comparable(group: TurnGroup): boolean {
  const { turn, items } = group
  if (!turn.cronJobId || turn.status !== 'completed' || !turn.completedAt || turn.error) return false
  const instruction = instructionOf(group)
  const answer = answerOf(items)
  if (!instruction || !answer?.text?.trim() || answer !== items.at(-1)) return false
  return items.every((item) => {
    if (item.status !== 'completed' || item.error || item.approval || item.input || item.attachments?.length || item.result?.artifacts?.length) return false
    if (item.childThreadId || item.taskId || item.launchItemId || item.sentByThreadId || item.fromRadar || item.memory?.length) return false
    if (item.type === 'toolCall') return completeRead(item)
    return !item.result && (item === instruction || item === answer || item.type === 'reasoning')
  })
}

// Exact comparisons only, including every read result and the original
// instruction. Different JSON representations can safely stay separate.
function sameRun(a: TurnGroup, b: TurnGroup): boolean {
  if (a.turn.threadId !== b.turn.threadId || a.turn.cronJobId !== b.turn.cronJobId || a.turn.agent !== b.turn.agent) return false
  if (a.items.length !== b.items.length || JSON.stringify(a.turn.model) !== JSON.stringify(b.turn.model)) return false
  return a.items.every((item, index) => {
    const other = b.items[index]!
    return item.type === other.type && item.text === other.text && item.tool === other.tool && item.arguments === other.arguments &&
      JSON.stringify(item.result) === JSON.stringify(other.result)
  })
}

/** Keep the latest result in full. Earlier copies remain in log order so
 * a search can unfold the exact turn, with all its original item IDs. */
export function scheduledRuns(groups: TurnGroup[], partial?: string): TurnGroup[][] {
  const runs: TurnGroup[][] = []
  let prior: TurnGroup | undefined
  for (const group of groups) {
    // An item page can begin mid-turn at a message the person steered
    // into the run. Only a complete turn can establish the instruction.
    const current = group.turn.id !== partial && comparable(group) ? group : undefined
    if (prior && current && sameRun(prior, current)) runs.at(-1)!.push(group)
    else runs.push([group])
    prior = current
  }
  return runs
}
