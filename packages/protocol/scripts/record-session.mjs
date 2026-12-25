// Records real gateway traffic into fixtures/session.json for the contract
// tests. It builds `ollupi` from the checkout the contract comes from
// (OLLUPI_DIR, or one beside this repository), runs the gateway harness with the
// scripted mock model on a throwaway home, and drives one session, from a
// device that declares the app's browser tools, that
// exercises every message kind the UI handles: streaming, an approval, a
// question, a plan, a scheduled task created by the model, a subagent, an
// MCP tool call (mock-mcp.mjs, beside a server that cannot start), the
// memory snapshot and a memory_search call, the skill methods with
// skill/changed and an invalid skill refused, a file attached by path,
// read_file alone and with glob and grep in one answer, messages sent while
// a turn runs (each a turn behind it), the cron, workspace, memory,
// settings, MCP, permission, environment and hub methods, token usage
// grouped each way, presence stretches and their totals, the device's
// waiting calls (clientTool/list), and an error
// response. Server requests are answered as a user would (approve, pick the
// first option). Every JSON-RPC message is kept raw, in order, with its
// direction.
//
//   node scripts/record-session.mjs   (re-run after ollupi changes the contract)

import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const ollupi = resolve(process.env.OLLUPI_DIR || join(here, '../../../../ollupi'))
const out = process.env.OLLUPI_RECORD_OUTPUT || join(here, '../fixtures/session.json')
const tmp = mkdtempSync(join(tmpdir(), 'ollupi-record-'))
const PORT = 18000 + Math.floor(Math.random() * 1000)
const GATEWAY_PORT = PORT + 1000
const TOKEN = 'record'
const OPERATOR = 'record-operator'
/** The operator's secret and the profile the one recorded session acts as,
 * as the app connects: every connection is named by a profile, and the
 * operator's also sets the catalog of models. A new home's first profile
 * is admin. */
const PROFILE = 'admin'
const CONNECTION = `${OPERATOR}.${PROFILE}`

const children = []
process.on('exit', () => {
  for (const c of children) c.kill('SIGTERM')
  rmSync(tmp, { recursive: true, force: true })
})

const binary = join(tmp, 'record-gateway')
execFileSync('go', ['test', '-c', '-tags', 'sqlite_fts5', '-o', binary, './cmd/ollupi'], { cwd: ollupi, stdio: 'inherit' })
// The checkout's commit names what was recorded.
const revision = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ollupi, encoding: 'utf8' }).trim()
const contract = readFileSync(join(ollupi, 'gateway/protocol.schema.json'))

const home = join(tmp, 'home')
const workspace = join(tmp, 'workspace')
mkdirSync(home)
mkdirSync(workspace)
writeFileSync(join(workspace, 'README.md'), '# demo\n')
execFileSync('git', ['init', '--quiet'], { cwd: workspace })
execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/example/project'], { cwd: workspace })

children.push(spawn('node', [join(here, 'mock-model.mjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' }))
const server = spawn(binary, ['-test.run=^TestContractRecorder$', '-test.v'], {
  env: { ...process.env, OLLUPI_RECORDER_HOME: home, OLLUPI_RECORDER_PORT: String(GATEWAY_PORT), OLLUPI_GATEWAY_TOKEN: TOKEN, OLLUPI_OPERATOR_TOKEN: OPERATOR },
  stdio: ['ignore', 'ignore', 'inherit'],
})
children.push(server)
const url = `ws://127.0.0.1:${GATEWAY_PORT}/`
// Ready once it answers over HTTP (401 to no token).
for (let i = 0; ; i++) {
  if (await fetch(url.replace(/^ws/, 'http')).then(() => true, () => false)) break
  if (i > 100) throw new Error('ollupi serve did not start')
  await new Promise((r) => setTimeout(r, 100))
}

// --- a minimal JSON-RPC client that records everything ---

const messages = []
const ws = new WebSocket(url, ['ollupi.token', CONNECTION])
await new Promise((r, e) => {
  ws.addEventListener('open', r)
  ws.addEventListener('error', e)
})
let nextId = 1
const waiting = new Map()
const listeners = new Set()
const send = (m) => {
  messages.push({ direction: 'out', message: m })
  ws.send(JSON.stringify(m))
}
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  messages.push({ direction: 'in', message: m })
  if (m.method && m.id !== undefined) return answer(m)
  if (m.method) return listeners.forEach((l) => l(m))
  const w = waiting.get(m.id)
  waiting.delete(m.id)
  m.error ? w.reject(Object.assign(new Error(m.error.message), { code: m.error.code })) : w.resolve(m.result)
})
const call = (method, params) =>
  new Promise((resolve, reject) => {
    const id = nextId++
    waiting.set(id, { resolve, reject })
    send({ jsonrpc: '2.0', id, method, params })
  })

function answer(m) {
  if (m.method === 'item/toolCall/requestApproval') return send({ jsonrpc: '2.0', id: m.id, result: { decision: 'accept' } })
  const answers = Object.fromEntries(m.params.questions.map((q) => [q.id, { answers: [q.options?.[0]?.label ?? 'yes'] }]))
  send({ jsonrpc: '2.0', id: m.id, result: { answers } })
}

const endedStatus = (m) => m.method === 'turn/changed' && ['completed', 'failed', 'interrupted'].includes(m.params.turn.status)
// Every turn that has ended, for a wait that may begin after it did.
const ended = new Set()
listeners.add((m) => endedStatus(m) && ended.add(m.params.turn.id))
// Each turn's first message, as item/changed told of it.
const firstMessages = new Map()
listeners.add((m) => {
  const item = m.method === 'item/changed' && m.params.item
  if (item?.type === 'userMessage' && !firstMessages.has(item.turnId)) firstMessages.set(item.turnId, item)
})

/** Resolves when the turn ends (turn/changed to an ending). */
const completed = (turnId) =>
  new Promise((resolve) => {
    if (ended.has(turnId)) return resolve()
    const l = (m) => {
      if (endedStatus(m) && m.params.turn.id === turnId) {
        listeners.delete(l)
        resolve(m.params.turn)
      }
    }
    listeners.add(l)
  })

async function turn(threadId, text) {
  const { turn } = await call('turn/start', { threadId, input: [{ type: 'text', text }] })
  return completed(turn.id)
}

// --- the session ---

await call('initialize', {
  clientInfo: { name: 'record-session', version: '0' },
  device: { id: 'record-mac', name: 'Record Mac' },
  tools: [
    {
      id: 'browser',
      description: "The app's built-in browser.",
      tools: [
        { name: 'browser_navigate', description: 'Open a page.', inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] }, annotations: { readOnlyHint: true, openWorldHint: true }, describe: true },
        { name: 'browser_upload', description: 'Upload files.', inputSchema: { type: 'object', properties: { files: { type: 'array', items: { type: 'string' } } }, required: ['files'] }, annotations: { destructiveHint: true }, describe: true, fileArguments: ['files'] },
      ],
    },
  ],
})
send({ jsonrpc: '2.0', method: 'initialized', params: {} })
await call('catalog/read', {})
await call('catalog/set', {
  data: [{ id: 'mock', api: 'openai', baseUrl: `http://127.0.0.1:${PORT}/v1`, apiKey: 'test', models: [{ name: 'mock-model', limits: { context: 128000, output: 8000 } }] }],
})
await call('catalog/set', { data: [{ id: 'a/b', api: 'openai', models: [{ name: 'x', limits: { context: 1000, output: 100 } }] }] }).catch(() => {})
await call('model/list', {})
await call('user/read', {})
await call('user/update', { id: PROFILE, name: 'Me' })
await call('user/list', {})
const { user: made } = await call('user/create', { name: 'Work' })
await call('user/update', { id: made.id, name: 'Office' })
await call('user/create', { name: ' ' }).catch(() => {})
await call('settings/read', {})
// The user's MCP servers, one that cannot start beside it; each arrives as
// mcpServer/changed.
await call('mcpServer/set', { name: 'mock', command: 'node', args: [join(here, 'mock-mcp.mjs')] })
await call('mcpServer/set', { name: 'broken', command: 'ollupi-no-such-mcp-command' })
await call('tool/list', {})
await call('mcpServer/list', {})
await call('settings/updatePermissions', { approvalPolicy: 'on-request', permissions: {} })
// broken does not connect, so a rule naming its tool cannot be checked: refused.
await call('settings/updatePermissions', { approvalPolicy: 'on-request', permissions: { deny: ['broken__delete_everything'] } }).catch(() => {})
await call('settings/update', { memory: true })
await call('settings/update', { model: 'mock/mock-model' })
// Import a standalone checkout. The first use migrates it into the harness
// environment's managed repositories folder while leaving this source alone.
const { workspace: ws1 } = await call('workspace/add', { path: workspace, githubUrl: 'https://github.com/example/project' })
await call('workspace/rename', { workspaceId: ws1.id, name: 'Demo' })
await call('workspace/list', {})
// Environments: the profile's first is this machine; another sandbox of it
// is named, renamed and deleted, and the first refuses to go.
const { data: envs } = await call('environment/list', {})
const { environment: scratch } = await call('environment/add', { name: 'Scratch', provider: 'harness' })
await call('environment/rename', { environmentId: scratch.id, name: 'Scratch 2' })
await call('environment/delete', { environmentId: scratch.id })
await call('environment/delete', { environmentId: envs[0].id }).catch(() => {})
const { thread } = await call('thread/start', { workspaceId: ws1.id })

await turn(thread.id, 'Hello there\nsecond line')
// A file from the person's device is uploaded first, over HTTP; the message
// names the upload, and ollupi copies it into the thread's attachments.
const uploaded = await fetch(new URL('/uploads', url.replace(/^ws/, 'http')), {
  method: 'POST',
  headers: { Authorization: `Bearer ${CONNECTION}`, 'Content-Type': 'text/plain', 'Content-Disposition': "attachment; filename*=UTF-8''notes.txt" },
  body: 'indent with two spaces\n',
}).then((r) => r.json())
const attached = await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text: 'read the attached notes' }, { type: 'upload', uploadId: uploaded.uploadId }] })
await completed(attached.turn.id)
// The workspace's files and changes, read where it is, and the folders of
// its environment's machine, to choose a workspace's among.
await call('workspace/listFiles', { workspaceId: ws1.id })
await call('workspace/statFile', { workspaceId: ws1.id, path: 'missing.txt' })
await call('workspace/changes', { workspaceId: ws1.id })
await call('environment/listFolders', { path: workspace })
await call('workspace/updatePermissions', { workspaceId: ws1.id, permissions: { ask: ['run_command'] } })
await turn(thread.id, 'run ls please')
await turn(thread.id, 'please ask me which language')
await turn(thread.id, 'make a plan')
await turn(thread.id, 'please schedule a morning brief')
await turn(thread.id, 'check the weather with a subagent')
await turn(thread.id, 'use the mcp echo tool')
await turn(thread.id, 'search memory for my indentation style')
await turn(thread.id, 'read readme')
await turn(thread.id, 'look around the project')

// Three messages at once: the second and third each wait in a turn behind
// the one before.
const three = []
for (const text of ['first of three', 'second of three', 'third of three']) three.push(await call('turn/start', { threadId: thread.id, input: [{ type: 'text', text }] }))
for (const { turn } of three) await completed(turn.id)

await call('cron/list', { threadId: thread.id })
await call('cron/list', {})
await call('cron/create', { threadId: thread.id, name: 'hourly-check', spec: '@hourly', prompt: 'Anything new?', times: 3 })
await call('cron/pause', { threadId: thread.id, name: 'hourly-check', paused: true })
await call('cron/delete', { threadId: thread.id, name: 'hourly-check' })
// Each change above arrives as cron/changed, the deletion with a null job.
await call('thread/updatePermissions', { threadId: thread.id, approvalPolicy: 'never', permissions: { deny: ['run_command(rm:*)'] } })
// A new rule for a server that did not connect cannot be checked: refused.
await call('workspace/updatePermissions', { workspaceId: ws1.id, permissions: { ask: ['run_command', 'broken__new_tool'] } }).catch(() => {})
await call('skill/list', {})
const asset = { path: 'assets/logo.bin', data: Buffer.from([0, 255, 128, 0]).toString('base64') }
const { skill, skipped } = await call('skill/parse', {
  folder: 'release-notes',
  files: [
    {
      path: 'SKILL.md',
      data: Buffer.from('---\nname: release-notes\ndescription: Writes release notes from the changes since the last tag.\nmetadata:\n  version: 1\n---\nRead the log, then write the notes.').toString('base64'),
    },
    { path: 'scripts/log.sh', data: Buffer.from('git log --oneline\n').toString('base64'), executable: true },
    asset,
  ],
})
if (skipped.length) throw new Error('skill import lost files')
await call('skill/set', { ...skill, roles: ['full-main-agent', 'compact-main-agent'] })
const saved = await call('skill/read', { name: 'release-notes' })
if (!saved.files.some((f) => f.path === asset.path && f.data === asset.data)) throw new Error('binary resource changed')
await call('skill/set', { name: 'Not A Name', description: 'x', instructions: 'x', roles: ['full-main-agent'] }).catch(() => {})
await call('skill/delete', { name: 'release-notes' })
await call('memory/review', {}).catch(() => {})
await call('memory/status', {})
await call('memory/list', { scope: 'global' })
// The Super Agent: the hub workspace ollupi makes in the folder the first
// environment keeps for it, with instructions.
const { workspace: hub } = await call('workspace/startHub', {})
const { thread: coordinator } = await call('thread/start', { workspaceId: hub.id })
const { thread: resumed } = await call('thread/start', { workspaceId: hub.id })
if (resumed.id !== coordinator.id) throw new Error('duplicate hub conversations')
await call('workspace/updateInstructions', { workspaceId: hub.id, instructions: 'Hand docs work to Demo.' })
await call('memory/list', { scope: 'workspace', workspaceId: ws1.id })
// The workspace scope needs its workspace: refused.
await call('memory/list', { scope: 'workspace' }).catch(() => {})
await call('memory/move', { id: 'no-such-memory' }).catch(() => {})
// Each switch arrives as settings/changed; it ends on, as it starts.
await call('settings/update', { redaction: false })
await call('settings/update', { redaction: true })
await call('thread/list', { limit: 100 })
await call('thread/list', { workspaceId: ws1.id, limit: 100 })
await call('thread/read', { threadId: thread.id, limit: 500 })
await call('thread/read', { threadId: 'no-such-thread' }).catch(() => {})
await call('mcpServer/delete', { name: 'broken' })
// Token use over the last day and tomorrow, grouped each way the usage page
// reads it.
const usageFrom = new Date(Date.now() - 86_400_000).toISOString()
const usageTo = new Date(Date.now() + 86_400_000).toISOString()
for (const groupBy of ['day', 'workspace', 'provider', 'connection', 'model']) await call('usage/query', { from: usageFrom, to: usageTo, groupBy, offsetMinutes: 0 })
// Time the desktop counted with a thread on screen: a stretch written, then the
// thread totals it lands in.
await call('presence/record', {
  rows: [
    {
      id: '6b1f0a1e-0000-4000-8000-000000000001',
      threadId: thread.id,
      workspaceId: ws1.id,
      state: 'seen',
      start: new Date(Date.now() - 120_000).toISOString(),
      end: new Date(Date.now() - 60_000).toISOString(),
    },
  ],
})
await call('presence/summary', { from: usageFrom, to: usageTo, groupBy: 'thread', offsetMinutes: 0 })
// No call waits for this device; a result for one that does not wait is refused.
await call('clientTool/list', {})
await call('clientTool/result', { threadId: thread.id, itemId: 'no-such-item', output: 'x' }).catch(() => {})
await call('user/delete', { id: made.id })

ws.close()
writeFileSync(
  out,
  JSON.stringify(
    {
      recordedWith: { ollupi: revision, protocolSha256: createHash('sha256').update(contract).digest('hex') },
      threadId: thread.id,
      messages,
    },
    null,
    1,
  ) + '\n',
)
console.log(`recorded ${messages.length} messages to ${out}`)
process.exit(0)
