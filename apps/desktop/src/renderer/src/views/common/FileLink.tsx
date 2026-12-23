// A workspace file's path wherever the conversation shows one, in a tool's
// output or a reply: a click opens the file in the Files panel. The file is
// where the workspace is, which may be another machine than the window's,
// so it opens nowhere else.

import { createContext, useContext, type MouseEvent, type ReactNode } from 'react'
import { workspacePath } from '../../domains/filePaths'
import { showFile } from '../../domains/navigation'
import type { WorkspaceRow } from '@ollupi/protocol'
import { useT } from '../../i18n'

/** The workspace of the thread on screen, whose files the Files panel shows. */
export const ThreadWorkspace = createContext<WorkspaceRow | undefined>(undefined)

/** Opens a path relative to the thread's workspace on a click; undefined
 * outside a thread. An empty rootPath still permits relative links. */
export function useOpenFile(): { rootPath: string; open(path: string, event: MouseEvent, approvalItemId?: string): void } | undefined {
  const workspace = useContext(ThreadWorkspace)
  if (!workspace) return undefined
  return {
    rootPath: workspace.rootPath,
    open: (path, event, approvalItemId) => {
      event.preventDefault()
      showFile(workspace.id, path, workspace.environmentId, approvalItemId)
    },
  }
}

/** Offer paths in replies as links. The Files panel reads one on click. */
export function ReplyPath({ text, children, fallback }: { text: string | undefined; children: ReactNode; fallback?: ReactNode }) {
  const t = useT().conversation.tool
  const opener = useOpenFile()
  const path = opener && text ? workspacePath(text, opener.rootPath) : undefined
  if (!opener || !path) return fallback ?? children
  return (
    <a href={`#${encodeURI(path)}`} title={t.openInFiles} onClick={(e) => opener.open(path, e)}>
      {children}
    </a>
  )
}
