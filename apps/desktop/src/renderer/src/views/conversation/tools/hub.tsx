// The hub's tools, as the Super Agent's conversation shows them: work
// handed to a project (a conversation started there, or a message to one),
// and a look at how things stand. Handing out is what it did for the user,
// so it reads as a result with a way into the conversation; looking around
// is a quiet line.

import { parseArguments, type ToolCall } from '@ollupi/core'
import { isToolPart, type ItemRow } from '@ollupi/protocol'
import { Button } from '@ollupi/ui'
import { ArrowUpRight, Eye, Send, Sparkles } from 'lucide-react'
import { openThread } from '../../../domains/conversation'
import { useThreadRow } from '../../../domains/threads'
import { useWorkspace } from '../../../domains/workspaces'
import { useT } from '../../../i18n'
import { threadTitle } from '../../../i18n/format'
import { modelName } from '../../common/modelName'
import { argumentsApproval, CallRow, statusFailure } from './CallRow'
import type { ToolView } from './types'

type Handoff = Extract<ToolCall, { kind: 'handoff' }>
type Followup = Extract<ToolCall, { kind: 'followup' }>

/** The conversation's title as the sidebar knows it, or a stand-in when it
 * is not loaded. */
function useConversationTitle(id: string | undefined): string {
  const m = useT()
  const row = useThreadRow(id)
  return row ? threadTitle(m, row) : m.conversation.tool.hub.someConversation
}

function OpenConversation({ id }: { id: string }) {
  const m = useT()
  return (
    <div>
      <Button size="sm" variant="ghost" icon={<ArrowUpRight size={14} />} onClick={() => void openThread(id)}>
        {m.conversation.tool.openSubagent}
      </Button>
    </div>
  )
}

export const handoff: ToolView<Handoff> = {
  title: (m, call) =>
    call.handoff.tool === 'start_conversation' ? m.conversation.tool.hub.start(call.handoff.args.title, m.conversation.tool.hub.someWorkspace) : m.conversation.tool.hub.send(m.conversation.tool.hub.someConversation),
  failure: (m, _call, item) => statusFailure(m, item),
  Call: HandoffCall,
  approval: argumentsApproval,
}

function HandoffCall({ item, call }: { item: ItemRow; call: Handoff }) {
  const m = useT()
  const h = m.conversation.tool.hub
  const { handoff: work, output } = call
  const connection = output?.connection ?? work.args.connection
  const target = work.tool === 'start_conversation' ? output?.conversation : work.args.conversation
  const workspace = useWorkspace(work.tool === 'start_conversation' ? work.args.workspace : undefined)
  const conversation = useConversationTitle(target)
  const title = work.tool === 'start_conversation' ? h.start(work.args.title, workspace?.name ?? h.someWorkspace) : h.send(conversation)
  return (
    <CallRow
      item={item}
      icon={Send}
      title={title}
      badge={output?.queued && <span className="shrink-0 text-small text-fg-subtle">{h.queued}</span>}
      failure={handoff.failure(m, call, item)}
    >
      {connection && <p className="selectable text-small break-all text-fg-subtle">{connection}</p>}
      <p className="selectable text-ui break-words whitespace-pre-wrap text-fg-muted">{work.args.message}</p>
      {target && item.status === 'completed' && <OpenConversation id={target} />}
    </CallRow>
  )
}

export const modelChange: ToolView<Extract<ToolCall, { kind: 'modelChange' }>> = {
  title: (m, call) => m.conversation.tool.hub.nextModel(m.conversation.tool.hub.someConversation, modelName(call.args.connection)),
  failure: (m, _call, item) => statusFailure(m, item),
  approval: argumentsApproval,
  Call: function ModelChangeCall({ item, call }) {
    const m = useT()
    const { connection, conversation } = call.args
    const title = m.conversation.tool.hub.nextModel(useConversationTitle(conversation), modelName(connection))
    return (
      <CallRow item={item} icon={Sparkles} title={title} failure={statusFailure(m, item)}>
        <p className="selectable text-small break-all text-fg-muted">{connection}</p>
        {item.status === 'completed' && <OpenConversation id={conversation} />}
      </CallRow>
    )
  },
}

export const followup: ToolView<Followup> = {
  title: (m, call) => {
    const h = m.conversation.tool.hub
    return call.tool === 'read_conversation' ? h.read_conversation(h.someConversation) : h[call.tool]
  },
  failure: (m, _call, item) => statusFailure(m, item),
  Call: FollowupCall,
  approval: argumentsApproval,
}

function FollowupCall({ item, call }: { item: ItemRow; call: Followup }) {
  const m = useT()
  const h = m.conversation.tool.hub
  const args = parseArguments(item)
  const read = call.tool === 'read_conversation' && isToolPart('read_conversation', 'arguments', args) ? args.conversation : undefined
  const conversation = useConversationTitle(read)
  const title = call.tool === 'read_conversation' ? h.read_conversation(conversation) : h[call.tool]
  return <CallRow item={item} icon={Eye} title={title} failure={followup.failure(m, call, item)} />
}
