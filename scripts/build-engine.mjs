#!/usr/bin/env node
// Builds the independent Ollupi and macOS Sandbox executables bundled by Desktop.

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const checkout = resolve(process.env.OLLUPI_DIR || join(root, '..', 'Ollupi'))
const runner = resolve(process.env.OLLUPI_MAC_RUNNER_DIR || join(root, '..', 'ollupi-sandbox-macos'))
const bin = join(root, 'apps', 'desktop', 'resources', 'bin')
if (!existsSync(join(checkout, 'sandbox', 'macrunner', 'provider.go'))) {
  throw new Error(`Ollupi checkout at ${checkout} must include the Mac Sandbox Provider`)
}
if (!existsSync(join(runner, 'go.mod'))) throw new Error(`Mac Sandbox checkout not found at ${runner}`)
// Verify the renderer against the same checkout that supplies the bundled executable.
execFileSync(process.execPath, [join(root, 'packages/protocol/scripts/generate.mjs'), '--check'], {
  cwd: root, stdio: 'inherit', env: { ...process.env, OLLUPI_DIR: checkout },
})
mkdirSync(bin, { recursive: true })
const build = (cwd, name, entry, flags = []) => {
  const binary = join(bin, name)
  console.log(`building ${name} from ${cwd}`)
  execFileSync('go', ['build', ...flags, '-trimpath', '-ldflags=-s', '-o', binary, entry], {
    cwd, stdio: 'inherit', env: { ...process.env, GOWORK: 'off' },
  })
  return binary
}
const out = build(checkout, 'ollupi', './cmd/ollupi', ['-tags', 'sqlite_fts5'])
build(runner, 'ollupi-sandbox-macos', '.')

let described = 'unknown'
try {
  described = execFileSync('git', ['describe', '--tags', '--dirty', '--always'], { cwd: checkout, encoding: 'utf8' }).trim()
} catch {
  // Not a checkout, or no tags: the binary is still built.
}
console.log(`ollupi ${described} -> ${out}`)
if (described.includes('dirty')) console.warn('the engine checkout has uncommitted changes: this binary is not the released one')
