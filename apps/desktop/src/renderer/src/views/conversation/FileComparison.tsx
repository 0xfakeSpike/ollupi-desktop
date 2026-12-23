import { approvalCallOf } from '@ollupi/core'
import type { FileChange, FileDiffResult } from '@ollupi/protocol'
import { Details, Loader } from '@ollupi/ui'
import { useEffect, useState } from 'react'
import { readChanges, readDiff } from '../../domains/changes'
import { documentChange, type DocumentChange } from '../../domains/documentChange'
import { workspacePath } from '../../domains/filePaths'
import { usePendingRequest } from '../../domains/requests'
import { useT } from '../../i18n'
import { CodeBlock } from '../common/Markdown'

interface FileRef {
  workspaceId: string
  environmentId?: string
  path: string
  rootPath: string
  approvalItemId?: string
  original?: string
}

/** A request links to one frozen change. Do not substitute a working-tree
 * comparison if it expires, the connection drops, or the path no longer matches. */
export function FileComparison(props: FileRef) {
  return props.approvalItemId
    ? <ProposedChange {...props} itemId={props.approvalItemId} />
    : <GitChange {...props} />
}

function ProposedChange({ itemId, path, rootPath, original }: FileRef & { itemId: string }) {
  const request = usePendingRequest(itemId)
  const t = useT().conversation.files
  const call = request?.kind === 'approval' && approvalCallOf(request.params)
  if (!call || call.kind !== 'file' || workspacePath(call.change.path, rootPath) !== path) {
    return <p className="text-ui text-fg-muted">{t.noProposal}</p>
  }
  return <Review key={request.params.approvalId} change={call.change} original={original} />
}

function Review({ change, original }: { change: FileChange; original?: string }) {
  const t = useT().conversation.files
  const [inline, setInline] = useState<DocumentChange>()
  useEffect(() => {
    let live = true
    setInline(undefined)
    if (original) void documentChange(original, change).then((value) => {
      if (live) setInline(value)
    }).catch(() => { /* The original diff is always available. */ })
    return () => { live = false }
  }, [change, original])
  if (!inline) return <Comparison title={t.proposal} text={change.diff} />
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <h3 className="text-ui font-medium text-warning">{t.proposal}</h3>
      <article className="selectable text-body whitespace-pre-wrap [overflow-wrap:anywhere]">
        {inline.before}
        {inline.removed && <del className="mr-1 rounded-sm bg-danger-soft px-1 text-danger">{inline.removed}</del>}
        {inline.added && <ins className="rounded-sm bg-success-soft px-1 font-semibold text-success underline-offset-4">{inline.added}</ins>}
        {inline.after}
      </article>
      <Details summary={t.rawDiff}>
        <CodeBlock code={change.diff} label="diff" />
      </Details>
    </div>
  )
}

/** Fetch the Git state only when the user asks to compare a workspace file. */
function GitChange({ workspaceId, environmentId, path }: FileRef) {
  const t = useT().conversation
  const [result, setResult] = useState<FileDiffResult | 'noGit' | 'unchanged' | 'unavailableDiff'>()
  useEffect(() => {
    let live = true
    async function read() {
      const changes = await readChanges(workspaceId, environmentId)
      if (!live) return
      if (!changes) return setResult('unavailableDiff')
      if (!changes.repo) return setResult('noGit')
      const file = changes.files.find((entry) => entry.path === path)
      if (!file) return setResult('unchanged')
      const diff = await readDiff(workspaceId, path, file.kind === 'untracked', environmentId)
      if (live) setResult(diff ?? 'unavailableDiff')
    }
    void read()
    return () => { live = false }
  }, [workspaceId, environmentId, path])
  if (!result) return <Loader label={t.changes.loadingDiff} />
  if (typeof result === 'string') return <p className="text-ui text-fg-muted">{t.files[result]}</p>
  return <Comparison title={t.files.git} {...result} />
}

function Comparison({ title, text, truncated }: { title: string } & FileDiffResult) {
  const t = useT().conversation
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <h3 className="text-ui font-medium">{title}</h3>
      {text ? <CodeBlock code={text} label="diff" /> : <p className="text-ui text-fg-muted">{t.files.unavailableDiff}</p>}
      {truncated && <p className="text-small text-fg-subtle">{t.changes.truncated}</p>}
    </div>
  )
}
