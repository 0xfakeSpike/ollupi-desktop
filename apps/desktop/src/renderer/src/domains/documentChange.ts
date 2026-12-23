import type { FileChange } from '@ollupi/protocol'

export interface DocumentChange {
  before: string
  removed: string
  added: string
  after: string
}

async function digest(text: string): Promise<string> {
  const data = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return 'sha256:' + Array.from(new Uint8Array(data), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Inline a single prose revision only when both complete documents match
 * the execution plan. The raw diff remains authoritative in all cases. */
export async function documentChange(original: string, change: FileChange): Promise<DocumentChange | undefined> {
  if (!change.before || !crypto.subtle || change.added !== 1 || change.removed !== 1) return
  const lines = change.diff.split('\n')
  const match = /^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@$/.exec(lines[2] ?? '')
  if (!match || !lines[0]?.startsWith('--- ') || !lines[1]?.startsWith('+++ ')) return
  const removedAt = lines.findIndex((line, index) => index > 2 && line.startsWith('-'))
  if (removedAt < 3 || !lines[removedAt + 1]?.startsWith('+')) return
  const at = Number(match[1]) - 1 + removedAt - 3
  const source = original.split('\n')
  const oldLine = lines[removedAt]!.slice(1)
  const nextLine = lines[removedAt + 1]!.slice(1)
  if (source[at] !== oldLine || !oldLine.trim() || !nextLine.trim() || oldLine === nextLine) return
  source[at] = nextLine
  if (await digest(original) !== change.before || await digest(source.join('\n')) !== change.after) return

  // Compare code points so splitting around a shared prefix cannot cut a surrogate pair.
  const old = Array.from(oldLine)
  const next = Array.from(nextLine)
  let left = 0
  let right = 0
  const length = Math.min(old.length, next.length)
  while (left < length && old[left] === next[left]) left++
  while (right < length - left && old.at(-right - 1) === next.at(-right - 1)) right++
  // Show a whole changed number (24 → 25), so the two alternatives
  // cannot be mistaken for one three-digit number.
  const digit = (c: string | undefined) => !!c && /[0-9]/.test(c)
  while (left && digit(old[left - 1]) && (digit(old[left]) || digit(next[left]))) left--
  while (right && digit(old[old.length - right]) && (digit(old.at(-right - 1)) || digit(next.at(-right - 1)))) right--
  const removed = old.slice(left, old.length - right).join('')
  const added = next.slice(left, next.length - right).join('')
  if (!removed.trim() && !added.trim()) return
  return {
    before: [...source.slice(0, at), old.slice(0, left).join('')].join('\n'),
    removed,
    added,
    after: [old.slice(old.length - right).join(''), ...source.slice(at + 1)].join('\n'),
  }
}
