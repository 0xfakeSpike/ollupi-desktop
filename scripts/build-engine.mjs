#!/usr/bin/env node
// Builds the ollupi binary the app ships, from a checkout of the engine:
// OLLUPI_DIR, or a sibling `../ollupi` (the one packages/protocol is
// generated from). It is the same `ollupi serve` anyone can run; the app
// starts it for the Mac it is installed on.

import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const checkout = resolve(process.env.OLLUPI_DIR || join(root, '..', 'ollupi'))
const out = join(root, 'apps', 'desktop', 'resources', 'bin', 'ollupi')

mkdirSync(dirname(out), { recursive: true })
console.log(`building ollupi from ${checkout}`)
execFileSync('go', ['build', '-tags', 'sqlite_fts5', '-trimpath', '-ldflags=-s', '-o', out, './cmd/ollupi'], { cwd: checkout, stdio: 'inherit' })

let described = 'unknown'
try {
  described = execFileSync('git', ['describe', '--tags', '--dirty', '--always'], { cwd: checkout, encoding: 'utf8' }).trim()
} catch {
  // Not a checkout, or no tags: the binary is still built.
}
console.log(`ollupi ${described} -> ${out}`)
if (described.includes('dirty')) console.warn('the engine checkout has uncommitted changes: this binary is not the released one')
