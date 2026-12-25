// What a turn made or changed, as files you can open: shown under the
// answer once the turn is over, so the result comes before the work behind
// it (PRODUCT.md, principle 0). A file inside the thread's workspace opens
// in the Files panel from its card; the files are where the workspace is,
// which may be another machine than the window's, so they open nowhere
// else.

import { FileText } from 'lucide-react'
import { useContext, useEffect, useState } from 'react'
import { workspacePath } from '../../domains/filePaths'
import { isImagePath, isVideoPath, readMedia } from '../../domains/files'
import { showFile } from '../../domains/navigation'
import { useT } from '../../i18n'
import { ThreadWorkspace } from '../common/FileLink'

/** Cards beyond this fold into a count; the steps list every file. */
const SHOWN = 3

export function ResultFiles({ paths }: { paths: string[] }) {
  const workspace = useContext(ThreadWorkspace)
  const t = useT().conversation.results
  if (paths.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      {paths.slice(0, SHOWN).map((path) => {
        // ollupi names a file inside the workspace relative to its root.
        const inside = workspace ? workspacePath(path, workspace.rootPath) : undefined
        const full = path.startsWith('/') || !workspace?.rootPath ? path : `${workspace.rootPath}/${path}`
        const slash = full.lastIndexOf('/')
        const name = full.slice(slash + 1)
        const folder = slash > 0 ? full.slice(full.lastIndexOf('/', slash - 1) + 1, slash) : ''
        const media = workspace && inside && (isImagePath(inside) || isVideoPath(inside))
        return (
          <div key={path} className="flex flex-col gap-2">
            {media && workspace && inside && (
              <InlineResultMedia
                workspaceId={workspace.id}
                environmentId={workspace.environmentId}
                path={inside}
                name={name}
                onOpen={() => showFile(workspace.id, inside, workspace.environmentId)}
              />
            )}
            <div className="flex w-full max-w-110 items-center gap-3 rounded-2xl bg-surface py-2.5 pr-2.5 pl-2.5">
              <button
                type="button"
                disabled={!inside}
                title={full}
                onClick={() => workspace && inside && showFile(workspace.id, inside, workspace.environmentId)}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none disabled:cursor-default disabled:opacity-70"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-canvas text-fg-muted">
                  <FileText size={18} aria-hidden />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-ui font-semibold text-fg">{name}</span>
                  {folder && <span className="truncate text-small text-fg-subtle">{t.inFolder(folder)}</span>}
                </span>
              </button>
            </div>
          </div>
        )
      })}
      {paths.length > SHOWN && <span className="pl-3 text-small text-fg-subtle">{t.more(paths.length - SHOWN)}</span>}
    </div>
  )
}

function InlineResultMedia({
  workspaceId,
  environmentId,
  path,
  name,
  onOpen,
}: {
  workspaceId: string
  environmentId?: string
  path: string
  name: string
  onOpen: () => void
}) {
  const [media, setMedia] = useState<{ kind: 'image' | 'video'; url: string }>()
  useEffect(() => {
    let live = true
    let shown: string | undefined
    void readMedia(workspaceId, path, environmentId).then((m) => {
      if (!live) return m && URL.revokeObjectURL(m.url)
      shown = m?.url
      setMedia(m)
    })
    return () => {
      live = false
      if (shown) URL.revokeObjectURL(shown)
    }
  }, [workspaceId, environmentId, path])
  if (!media) return null
  if (media.kind === 'video') {
    return <video src={media.url} controls playsInline preload="metadata" className="max-h-110 max-w-full self-start rounded-xl bg-surface" aria-label={name} />
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="max-w-full self-start overflow-hidden rounded-xl bg-surface focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
    >
      <img src={media.url} alt={name} className="max-h-96 max-w-full rounded-xl object-contain" />
    </button>
  )
}
