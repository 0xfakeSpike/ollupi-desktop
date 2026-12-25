// A workspace's files as the Files panel shows them, read where the
// workspace is, through ollupi: the window may run on another machine than
// the workspace. Paths are relative to the workspace root.

import type { FileEntryRow, FilePreviewRow } from '@ollupi/protocol'
import { gateway } from '../gateway/connection'
import { gatewayFetch, gatewayPath } from '../gateway/http'
import { run } from '../gateway/run'
import { desktop } from '../platform/desktop'

/** Opens a path of this Mac (the app's own data and logs) in the app the
 * system gives it. */
export function openPath(path: string): Promise<void | undefined> {
  return run((e) => e.files.open, () => desktop.openPath(path))
}

export function readFolder(workspaceId: string, path: string, environmentId?: string): Promise<FileEntryRow[] | undefined> {
  return run((e) => e.files.list, async () => (await gateway().call('workspace/listFiles', { workspaceId, path, environmentId })).data)
}

const IMAGE_EXT = /\.(?:png|jpe?g|gif|webp|svg)$/i
const VIDEO_EXT = /\.(?:mp4|m4v|webm|mov)$/i

export function isImagePath(path: string): boolean {
  return IMAGE_EXT.test(path.split(/[?#]/, 1)[0] ?? path)
}

export function isVideoPath(path: string): boolean {
  return VIDEO_EXT.test(path.split(/[?#]/, 1)[0] ?? path)
}

/** A file as the preview shows it: the start of its text, or an image, a
 * video, or a PDF read whole, or none of these. */
export type FilePreview =
  | { kind: 'text'; size: number; text: string; truncated: boolean }
  | { kind: 'image'; size: number; url: string }
  | { kind: 'video'; size: number; url: string }
  | { kind: 'pdf'; size: number; data: Uint8Array<ArrayBuffer> }
  | { kind: 'binary'; size: number }

export function readPreview(workspaceId: string, path: string, environmentId?: string): Promise<FilePreview | undefined> {
  return run((e) => e.files.read, async () => {
    const f = await gateway().call('workspace/readFile', { workspaceId, path, environmentId })
    return previewOf(workspaceId, path, f, environmentId)
  })
}

async function previewOf(workspaceId: string, path: string, f: FilePreviewRow, environmentId?: string): Promise<FilePreview> {
  if ((f.kind as string) === 'video' || (f.kind === 'binary' && isVideoPath(path))) {
    return { kind: 'video', size: f.size, url: URL.createObjectURL(await readWhole(workspaceId, path, environmentId)) }
  }
  switch (f.kind) {
    case 'text':
      return { kind: 'text', size: f.size, text: f.text ?? '', truncated: !!f.truncated }
    case 'image':
      return { kind: 'image', size: f.size, url: URL.createObjectURL(await readWhole(workspaceId, path, environmentId)) }
    case 'pdf':
      return { kind: 'pdf', size: f.size, data: new Uint8Array(await (await readWhole(workspaceId, path, environmentId)).arrayBuffer()) }
  }
  return { kind: 'binary', size: f.size }
}

/** Lets go of what a preview holds: an image's or video's object URL. */
export function releasePreview(f: FilePreview | undefined): void {
  if (f?.kind === 'image' || f?.kind === 'video') URL.revokeObjectURL(f.url)
}

/** A whole file of the workspace, as the gateway serves an image or PDF. */
async function readWhole(workspaceId: string, path: string, environmentId?: string): Promise<Blob> {
  const url = gatewayPath('workspaceFile', { workspace: workspaceId, path })
  const query = environmentId ? '?' + new URLSearchParams({ environmentId }).toString() : ''
  return (await gatewayFetch(url + query)).blob()
}

/** An image or video a Markdown reply or file in the workspace shows, as an
 * object URL, read quietly: one that is missing, too large or not media is
 * no failure. The caller revokes the URL. */
export async function readMedia(workspaceId: string, path: string, environmentId?: string): Promise<{ kind: 'image' | 'video'; url: string } | undefined> {
  try {
    if (isVideoPath(path)) {
      const f = await gateway().call('workspace/readFile', { workspaceId, path, environmentId })
      if ((f.kind as string) === 'video' || f.kind === 'binary') {
        return { kind: 'video', url: URL.createObjectURL(await readWhole(workspaceId, path, environmentId)) }
      }
      return undefined
    }
    const f = await gateway().call('workspace/readFile', { workspaceId, path, environmentId })
    return f.kind === 'image' ? { kind: 'image', url: URL.createObjectURL(await readWhole(workspaceId, path, environmentId)) } : undefined
  } catch {
    return undefined
  }
}

export async function readImage(workspaceId: string, path: string, environmentId?: string): Promise<string | undefined> {
  const m = await readMedia(workspaceId, path, environmentId)
  if (!m) return undefined
  if (m.kind !== 'image') {
    URL.revokeObjectURL(m.url)
    return undefined
  }
  return m.url
}
