// Picks the renderer for an item by its type; one case per ItemType.

import { approvalCallOf } from '@ollupi/core'
import type { ItemRow } from '@ollupi/protocol'
import { memo } from 'react'
import { usePendingRequest } from '../../../domains/requests'
import { ApprovalCard } from '../../requests/ApprovalCard'
import { AgentMessage, Reasoning, UserMessage } from './Messages'
import { CompactionMarker, ErrorItem, MemoryContext } from './SystemItems'
import { ToolCallView } from '../tools'
import { AgentReport } from './AgentReport'

/** editable: the thread's latest message, which can be taken back to edit. */
export const ItemView = memo(function ItemView({ item, editable }: { item: ItemRow; editable?: boolean }) {
  switch (item.type) {
    case 'userMessage':
      return <UserMessage item={item} editable={editable} />
    case 'agentMessage':
      return <AgentMessage item={item} />
    case 'reasoning':
      return <Reasoning item={item} />
    case 'toolCall':
      if (item.status === 'pending' && !item.error && !item.taskId && !item.client && (item.tool === 'write_file' || item.tool === 'edit_file')) {
        return <PendingFile item={item} />
      }
      return <ToolCallView item={item} />
    case 'contextCompaction':
      return <CompactionMarker />
    case 'memoryContext':
      return <MemoryContext item={item} />
    case 'error':
      return <ErrorItem item={item} />
    case 'notice':
      return item.error ? <ErrorItem item={item} /> : <div className="selectable text-ui break-words whitespace-pre-wrap text-fg-muted">{item.text}</div>
    case 'agentReport':
      return <AgentReport item={item} />
  }
})

/** The live card already has the file, counts and frozen diff. Before a
 * request arrives and after it settles, keep the normal call and status. */
function PendingFile({ item }: { item: ItemRow }) {
  const request = usePendingRequest(item.id)
  if (request?.kind === 'approval' && approvalCallOf(request.params).kind === 'file') {
    return <ApprovalCard request={request} />
  }
  return <ToolCallView item={item} />
}
