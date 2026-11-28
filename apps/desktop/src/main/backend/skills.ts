// A skill folder of this Mac, read for import. The folder goes to the
// server whole, and the server reads it as a skill (skill/parse), as it
// reads every skill: this app parses no SKILL.md itself. Hidden files and
// folders, such as .git, stay behind, as the server would leave them out.

import { GatewayLimits } from '@ollupi/protocol'
import { lstat, readdir, readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { SkillFolder } from '../../shared/ipc'

/** What a request may carry, base64 and all, with room for the rest. */
const MAX_BYTES = Math.floor((GatewayLimits.messageBytes * 3) / 4) - (64 << 10)
const MAX_FILES = 1000

export async function readSkillFolder(dir: string): Promise<SkillFolder> {
  const files: Extract<SkillFolder, { ok: true }>['files'] = []
  let bytes = 0
  const walk = async (rel: string): Promise<string | undefined> => {
    for (const entry of await readdir(join(dir, rel), { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue
      const path = rel ? `${rel}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        const err = await walk(path)
        if (err) return err
        continue
      }
      // A link could reach anywhere on this Mac; only the folder's own files go.
      if (!entry.isFile()) continue
      const info = await lstat(join(dir, path))
      bytes += info.size
      if (bytes > MAX_BYTES) return `the folder holds more than ${Math.floor(MAX_BYTES / (1 << 20))} MB`
      if (files.length >= MAX_FILES) return `the folder holds more than ${MAX_FILES} files`
      const data = await readFile(join(dir, path))
      files.push({ path, data: data.toString('base64'), ...((info.mode & 0o111) !== 0 && { executable: true }) })
    }
    return undefined
  }
  try {
    const err = await walk('')
    if (err) return { ok: false, error: err }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
  return { ok: true, folder: basename(dir), files }
}
