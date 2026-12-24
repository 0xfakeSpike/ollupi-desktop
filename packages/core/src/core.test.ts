import type { ContextStats, ItemRow, ThreadPageResult, ThreadRow, TurnRow } from '@ollupi/protocol'
import { describe, expect, it } from 'vitest'
import {
  activeTurn,
  contextUse,
  lastConnection,
  latestContextCall,
  modelCalls,
  appendDelta,
  applyEvent,
  approvalCallOf,
  callOf,
  commandFailed,
  commandLine,
  turnTasks,
  groupByTurn,
  groupByWorkspace,
  hubOf,
  groupReads,
  readText,
  reportOf,
  asRan,
  queuedTurns,
  turnMessages,
  turnStartedAt,
  promptMemory,
  prependPage,
  refreshFromPage,
  removeThread,
  threadLink,
  threadCursor,
  timelineFromPage,
  titleFromMessage,
  upsertItem,
  upsertThread,
  upsertTurn,
  unread,
  waitingFor,
  awaitedReports,
  waitsForAnswer,
  waitsForApproval,
  elapsed,
  span,
  cronSpec,
  scheduleOf,
  onceAt,
  type Schedule,
} from './index'

const thread = (extra: Partial<ThreadRow> = {}): ThreadRow => ({
  id: 'th',
  workspaceId: 'scratch',
  title: 'hello',
  settings: { permissions: {} },
  status: 'idle',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...extra,
})

const turn = (id: string, status: TurnRow['status'] = 'completed'): TurnRow => ({
  id,
  threadId: 'th',
  status,
  model: { name: 'm', connection: 'm' },
  agent: 'full-main-agent',
  usage: { inputTokens: 0, cachedInputTokens: 0, cacheWriteInputTokens: 0, outputTokens: 0 },
  responses: [],
  queuedAt: '2026-01-01T00:00:00Z',
})

const item = (id: string, seq: number, extra: Partial<ItemRow> = {}): ItemRow => ({
  id,
  turnId: 'u1',
  seq,
  updated: seq,
  type: 'agentMessage',
  status: 'completed',
  startedAt: '2026-01-01T00:00:00Z',
  ...extra,
})

const page = (items: ItemRow[], turns: TurnRow[], hasMore = false, seq = 10): ThreadPageResult => ({ thread: thread(), turns, items, seq, hasMore })

describe('timeline', () => {
  it('shows a hub model change without rewriting the active turn', () => {
    const t = timelineFromPage(page([], [turn('u1', 'inProgress')]))
    const updated = applyEvent(t, { method: 'thread/changed', params: { threadId: 'th', thread: thread({ nextConnection: 'p/new' }), seq: 11 } })
    expect(lastConnection(updated)).toBe('p/new')
    expect(activeTurn(updated)?.model.connection).toBe('m')
    expect(lastConnection(t)).toBe('m')
  })

  it('sorts pages and merges an older page without duplicates', () => {
    const t = timelineFromPage(page([item('c', 3), item('b', 2)], [turn('u1')], true))
    expect(t.items.map((i) => i.id)).toEqual(['b', 'c'])
    const merged = prependPage(t, page([item('a', 1), item('b', 2)], [turn('u0'), turn('u1')]))
    expect(merged.items.map((i) => i.id)).toEqual(['a', 'b', 'c'])
    expect(merged.turns.map((x) => x.id)).toEqual(['u0', 'u1'])
    expect(merged.hasMore).toBe(false)
  })

  it('applies only what was committed after the page was read', () => {
    let t = timelineFromPage(page([item('a', 1, { text: 'old' })], [turn('u1', 'inProgress')], false, 5))
    t = applyEvent(t, { method: 'item/changed', params: { threadId: 'th', item: item('a', 1, { text: 'stale', updated: 4 }), seq: 4 } })
    expect(t.items[0]!.text).toBe('old')
    t = applyEvent(t, { method: 'item/changed', params: { threadId: 'th', item: item('a', 1, { text: 'new', updated: 6 }), seq: 6 } })
    t = applyEvent(t, { method: 'turn/changed', params: { threadId: 'th', turn: turn('u1'), seq: 6 } })
    expect([t.items[0]!.text, t.turns[0]!.status]).toEqual(['new', 'completed'])
    // An item changed twice keeps its latest change, whatever order they come in.
    t = upsertItem(t, item('a', 1, { text: 'newer', updated: 8 }))
    t = upsertItem(t, item('a', 1, { text: 'new', updated: 6 }))
    expect(t.items[0]!.text).toBe('newer')
  })

  it('streams text into an item made for it until the item is kept', () => {
    let t = timelineFromPage(page([item('a', 1)], [turn('u1', 'inProgress')]))
    const delta = (itemId: string, d: string, offset: number) => ({ turnId: 'u1', itemId, type: 'agentMessage' as const, delta: d, offset })
    t = appendDelta(appendDelta(t, delta('m', 'Hel', 0)), delta('m', 'lo', 3))
    expect(t.items.map((i) => [i.id, i.text, i.status])).toEqual([
      ['a', undefined, 'completed'],
      ['m', 'Hello', 'inProgress'],
    ])
    // Kept, it is the log's: a delta after it changes nothing.
    t = upsertItem(t, item('m', 2, { text: 'Hello!' }))
    t = appendDelta(t, delta('m', 'x', 6))
    expect(t.items.map((i) => i.text)).toEqual([undefined, 'Hello!'])
  })

  it('puts a delta where its offset says, so a repeated one does not repeat its text', () => {
    let t = timelineFromPage(page([], [turn('u1', 'inProgress')]))
    const delta = (d: string, offset: number) => ({ turnId: 'u1', itemId: 'm', type: 'agentMessage' as const, delta: d, offset })
    t = appendDelta(appendDelta(t, delta('你好', 0)), delta('😀!', 2))
    // Sent again after a reconnect, the same deltas leave the text as it was.
    t = appendDelta(appendDelta(t, delta('你好', 0)), delta('😀!', 2))
    expect(t.items[0]!.text).toBe('你好😀!')
    t = appendDelta(t, delta(' ok', 5))
    expect(t.items[0]!.text).toBe('你好😀! ok')
  })

  it('waits for the kept item when a delta was missed', () => {
    const start = timelineFromPage(page([], [turn('u1', 'inProgress')]))
    const delta = (d: string, offset: number) => ({ turnId: 'u1', itemId: 'm', type: 'agentMessage' as const, delta: d, offset })
    // Its first delta missed, the item is not made from a later one.
    expect(appendDelta(start, delta('lo', 3)).items).toEqual([])
    const t = appendDelta(appendDelta(start, delta('Hel', 0)), delta('!', 5))
    expect(t.items[0]!.text).toBe('Hel')
    expect(upsertItem(t, item('m', 2, { text: 'Hello!' })).items[0]!.text).toBe('Hello!')
  })

  it('drops streamed text the turn never kept', () => {
    const streamed = (t: ReturnType<typeof timelineFromPage>) => appendDelta(t, { turnId: 'u1', itemId: 'm', type: 'agentMessage', delta: 'Hel', offset: 0 })
    const start = timelineFromPage(page([], [turn('u1', 'inProgress')]))
    expect(upsertItem(streamed(start), item('e', 2, { type: 'error', error: 'model failed' })).items.map((i) => i.id)).toEqual(['e'])
    expect(upsertTurn(streamed(start), turn('u1', 'interrupted')).items).toEqual([])
  })

  it('follows the turn in progress through its status', () => {
    let t = upsertTurn(timelineFromPage(page([], [turn('u1')])), turn('u2', 'inProgress'))
    expect(activeTurn(t)?.id).toBe('u2')
    t = upsertTurn(t, turn('u2'))
    expect(activeTurn(t)).toBeUndefined()
  })

  it('takes the turns behind the one in progress as queued, each with its message', () => {
    const t = timelineFromPage(
      page(
        [item('m1', 1, { type: 'userMessage', text: 'go' }), item('m2', 3, { turnId: 'u2', type: 'userMessage', text: 'and this' }), item('m3', 4, { turnId: 'u3', type: 'userMessage', text: 'and that' })],
        [turn('u1', 'inProgress'), turn('u2', 'queued'), turn('u3', 'queued')],
      ),
    )
    expect(activeTurn(t)?.id).toBe('u1')
    expect(queuedTurns(t).map((x) => x.id)).toEqual(['u2', 'u3'])
    expect(turnMessages(t, 'u3').map((x) => x.text)).toEqual(['and that'])
  })

  it('says what the turn in progress waits for: its own calls, or a subagent by the status', () => {
    const asks = item('c', 1, { type: 'toolCall', status: 'pending', approval: { approvalId: 'a', askedAt: '2026-01-01T00:00:00Z', availableDecisions: ['accept', 'decline'] } })
    const answer = item('q', 2, { type: 'toolCall', status: 'inProgress', input: { request: {}, askedAt: '2026-01-01T00:00:00Z', answered: false } })
    const running = (items: ItemRow[]) => timelineFromPage(page(items, [turn('u1', 'inProgress')]))
    expect(waitingFor(running([]), 'active')).toBeUndefined()
    expect(waitingFor(running([asks, answer]), 'active')).toBe('approval')
    expect(waitingFor(running([answer]), 'active')).toBe('answer')
    expect(waitingFor(running([]), 'waitingOnUserInput')).toBe('answer')
    expect(waitingFor(running([]), 'waitingOnApproval')).toBe('approval')
    expect(waitingFor(timelineFromPage(page([asks], [turn('u1')])), 'waitingOnApproval')).toBeUndefined()
  })

  it('waits for the subagents the turn launched once it has nothing else under way', () => {
    const launch = item('s', 1, { type: 'toolCall', tool: 'general-sub-agent', childThreadId: 'child' })
    const running = (items: ItemRow[]) => timelineFromPage(page(items, [turn('u1', 'inProgress')]))
    const task = item('t', 2, { type: 'toolCall', tool: 'run_command', taskId: 'task' })
    expect(awaitedReports(running([launch]))).toEqual({ subagents: 1, tasks: 0 })
    expect(awaitedReports(running([task]))).toEqual({ subagents: 0, tasks: 1 })
    expect(awaitedReports(running([launch, task]))).toEqual({ subagents: 1, tasks: 1 })
    expect(awaitedReports(running([launch, task, item('r', 3, { type: 'agentReport', launchItemId: 't', taskId: 'task' })]))).toEqual({ subagents: 1, tasks: 0 })
    expect(awaitedReports(running([launch, item('c', 2, { type: 'toolCall', status: 'inProgress' })]))).toBeUndefined()
    expect(awaitedReports(running([launch, item('r', 2, { type: 'agentReport', launchItemId: 's' })]))).toBeUndefined()
    expect(awaitedReports(timelineFromPage(page([launch], [turn('u1')])))).toBeUndefined()
  })

  it('drops a reply a newer user message overtook, and what its call streams after', () => {
    const running = timelineFromPage(page([item('m1', 1, { type: 'userMessage' })], [turn('u1', 'inProgress')]))
    const streamed = appendDelta(running, { turnId: 'u1', itemId: 'a1', type: 'agentMessage', delta: 'Half an ans', offset: 0 })
    const steered = upsertItem(streamed, item('m2', 2, { type: 'userMessage' }))
    expect(steered.items.map((i) => i.id)).toEqual(['m1', 'm2'])
    const late = appendDelta(steered, { turnId: 'u1', itemId: 'a1', type: 'agentMessage', delta: 'wer', offset: 11 })
    expect(late.items.map((i) => i.id)).toEqual(['m1', 'm2'])
    // The next call, which saw the message, streams as usual.
    expect(appendDelta(late, { turnId: 'u1', itemId: 'a2', type: 'agentMessage', delta: 'Now', offset: 0 }).items.map((i) => i.id)).toEqual(['m1', 'm2', 'a2'])
  })

  it('keeps older loaded history when refreshing from the latest page', () => {
    const t = prependPage(timelineFromPage(page([item('c', 3)], [turn('u1')], true)), page([item('b', 2)], [], true))
    const r = refreshFromPage(t, page([item('c', 3), item('d', 4)], [turn('u1')], true, 20))
    expect(r.items.map((i) => i.id)).toEqual(['b', 'c', 'd'])
    expect(r.seq).toBe(20)
  })

  it('starts a turn once it is queued and the turn before it has ended', () => {
    const at = (id: string, queuedAt: string, completedAt?: string): TurnRow => ({ ...turn(id), queuedAt, completedAt })
    const t = { turns: [at('u1', '2026-01-01T00:00:00Z', '2026-01-01T00:00:09Z'), at('u2', '2026-01-01T00:00:05Z'), at('u3', '2026-01-01T00:00:20Z')] }
    expect(t.turns.map((x) => turnStartedAt(t, x))).toEqual(['2026-01-01T00:00:00Z', '2026-01-01T00:00:09Z', undefined])
  })

  it('groups items under turns; a turn without loaded items has no group', () => {
    const t = timelineFromPage(page([item('a', 1), item('b', 2, { turnId: 'u2' })], [turn('u1'), turn('u2'), turn('u3', 'queued')]))
    expect(groupByTurn(t).map((g) => [g.turn.id, g.items.length])).toEqual([
      ['u1', 1],
      ['u2', 1],
    ])
  })
})

describe('threads', () => {
  it('orders like thread/list: updatedAt, then createdAt, newest first', () => {
    let list = upsertThread([], thread({ id: 'a', status: 'active' }))
    list = upsertThread(list, thread({ id: 'b', createdAt: '2026-01-02T00:00:00Z' }))
    list = upsertThread(list, thread({ id: 'c', updatedAt: '2026-02-01T00:00:00Z' }))
    expect(list.map((t) => t.id)).toEqual(['c', 'b', 'a'])
    list = upsertThread(list, thread({ id: 'a', title: 'renamed' }))
    expect(list.find((t) => t.id === 'a')).toMatchObject({ title: 'renamed', status: 'idle' })
  })

  it('drops a thread once archived or deleted', () => {
    const list = upsertThread(upsertThread([], thread({ id: 'a' })), thread({ id: 'b' }))
    expect(upsertThread(list, thread({ id: 'a', archivedAt: '2026-03-01T00:00:00Z' })).map((t) => t.id)).toEqual(['b'])
    expect(removeThread(list, 'b').map((t) => t.id)).toEqual(['a'])
  })

  it('titles a thread from the first line of its first message', () => {
    expect(titleFromMessage('\n  Fix   the build \nthen deploy')).toBe('Fix the build')
    expect(titleFromMessage('x'.repeat(80))).toBe('x'.repeat(60) + '…')
    expect(titleFromMessage('', ['screenshot.png'])).toBe('screenshot.png')
    expect(titleFromMessage('')).toBe('')
  })

  it('orders threads updated and created together by id, as thread/list does', () => {
    const list = upsertThread(upsertThread([], thread({ id: 'a' })), thread({ id: 'b' }))
    expect(list.map((t) => t.id)).toEqual(['b', 'a'])
    expect(threadCursor(list[1]!)).toEqual({ updatedAt: list[1]!.updatedAt, createdAt: list[1]!.createdAt, id: 'a' })
  })

  it('keeps subagents out of the list', () => {
    expect(upsertThread([], thread({ id: 'child', parentThreadId: 'th', role: 'general-sub-agent' }))).toEqual([])
    expect(upsertThread([], thread({ id: 'explorer', parentThreadId: 'th', role: 'explore-sub-agent' }))).toEqual([])
  })

  it('keeps the hub out of the project groups', () => {
    const ws = { id: 'w', name: 'W', environmentId: 'here', rootPath: '/w', kind: 'project' as const, providers: {}, settings: { permissions: {} }, createdAt: '', updatedAt: '' }
    const hub = { ...ws, id: 'hub', kind: 'hub' as const }
    const list = [thread({ id: 'plan', workspaceId: 'hub' }), thread({ id: 'work', workspaceId: 'w' })]
    expect(groupByWorkspace([hub, ws], list).map((g) => g.workspace.id)).toEqual(['w'])
    expect(hubOf([ws, hub])?.id).toBe('hub')
    expect(hubOf([ws, { ...hub, archivedAt: '2026-01-01T00:00:00Z' }])).toBeUndefined()
  })

  it('groups by active workspace, a scratch one as any other', () => {
    const ws = { id: 'w', name: 'W', environmentId: 'here', rootPath: '/w', kind: 'project' as const, providers: {}, settings: { permissions: {} }, createdAt: '', updatedAt: '' }
    const scratch = { ...ws, id: 'scratch', name: 'Scratch', rootPath: '', kind: 'scratch' as const }
    const list = upsertThread(upsertThread([], thread({ workspaceId: 'w' })), thread({ id: 'loose' }))
    const groups = groupByWorkspace([ws, scratch, { ...ws, id: 'old', archivedAt: '2026-01-01T00:00:00Z' }], list)
    expect(groups.map((g) => [g.workspace.id, g.threads.map((t) => t.id)])).toEqual([
      ['w', ['th']],
      ['scratch', ['loose']],
    ])
  })

  it('puts what waits on the person first: its threads, then its workspace', () => {
    const ws = (id: string) => ({ id, name: id, environmentId: 'here', rootPath: `/${id}`, kind: 'project' as const, providers: {}, settings: { permissions: {} }, createdAt: '', updatedAt: '' })
    const at = (id: string, workspaceId: string, updatedAt: string, status: ThreadRow['status']): ThreadRow => thread({ id, workspaceId, updatedAt, status })
    // Newest first, as thread/list orders them.
    const list = [
      at('a1', 'a', '2026-01-06T00:00:00Z', 'active'),
      at('loose1', 's', '2026-01-05T00:00:00Z', 'idle'),
      at('b1', 'b', '2026-01-04T00:00:00Z', 'idle'),
      at('b2', 'b', '2026-01-03T00:00:00Z', 'waitingOnUserInput'),
      at('loose2', 's', '2026-01-02T00:00:00Z', 'waitingOnApproval'),
      at('c1', 'c', '2026-01-01T12:00:00Z', 'waitingOnApproval'),
      at('b3', 'b', '2026-01-01T00:00:00Z', 'waitingOnApproval'),
    ]
    const groups = groupByWorkspace([ws('a'), ws('b'), ws('c'), ws('d'), { ...ws('s'), kind: 'scratch' as const }], list)
    expect(groups.map((g) => [g.workspace.id, g.threads.map((t) => t.id)])).toEqual([
      ['s', ['loose2', 'loose1']],
      ['b', ['b2', 'b3', 'b1']],
      ['c', ['c1']],
      ['a', ['a1']],
      ['d', []],
    ])
  })
  it('is unread from the end of a turn until read, as the engine says', () => {
    expect(unread(thread())).toBe(false)
    expect(unread(thread({ repliedAt: '2026-01-01T00:00:01.5Z' }))).toBe(true)
    expect(unread(thread({ repliedAt: '2026-01-01T00:00:01.5Z', readAt: '2026-01-01T00:00:01.25Z' }))).toBe(true)
    expect(unread(thread({ repliedAt: '2026-01-01T00:00:01.25Z', readAt: '2026-01-01T00:00:01.5Z' }))).toBe(false)
  })

  it('orders workspaces by the work done in them last, not by when they were added', () => {
    const ws = (id: string, updatedAt: string) => ({ id, name: id, environmentId: 'here', rootPath: `/${id}`, kind: 'project' as const, providers: {}, settings: { permissions: {} }, createdAt: updatedAt, updatedAt })
    const at = (id: string, workspaceId: string, updatedAt: string): ThreadRow => thread({ id, workspaceId, updatedAt })
    // workspace/list's order: the workspaces changed last first.
    const workspaces = [ws('docs', '2026-01-08T00:00:00Z'), ws('app', '2026-01-07T00:00:00Z'), ws('fresh', '2026-01-09T12:00:00.5Z'), ws('old', '2026-01-01T00:00:00Z')]
    const list = [at('s1', 'app', '2026-01-11T14:31:31.610699Z'), at('d1', 'docs', '2026-01-08T08:28:18.489406Z'), at('o1', 'old', '2026-01-09T12:00:00.25Z')]
    expect(groupByWorkspace(workspaces, list).map((g) => g.workspace.id)).toEqual(['app', 'fresh', 'old', 'docs'])
  })

  it('reads a link to a conversation, and leaves other links', () => {
    expect([threadLink('#thread-abc'), threadLink('#fn-1'), threadLink('#thread-'), threadLink(undefined)]).toEqual(['abc', undefined, undefined, undefined])
  })
})

describe('calls', () => {
  const call = (extra: Partial<ItemRow>) => item('c', 1, { type: 'toolCall', status: 'pending', ...extra })
  const prepared = { cwd: '/w', settingsDigest: '', argumentsDigest: '', program: 'git', args: ['commit', '-m', "it's"] }

  it('reads the frozen command; before preparation it is any tool', () => {
    const c = call({ tool: 'run_command', arguments: JSON.stringify({ program: 'ls', args: ['-la'] }), preparedExecution: prepared })
    const read = callOf(c)
    expect(read.kind === 'command' && [commandLine(read.command), read.command.cwd]).toEqual([`git commit -m 'it'\\''s'`, '/w'])
    expect(callOf({ ...c, preparedExecution: undefined })).toEqual({ kind: 'tool', name: 'run_command', server: undefined })
  })

  it('reads command output only when it matches the contract', () => {
    const output = { stdout: 'ok', stderr: '', exit_code: 2, work_dir: '/w', truncated: true }
    const done = callOf(call({ tool: 'run_command', status: 'completed', preparedExecution: prepared, result: { output } }))
    expect(done.kind === 'command' && done.output).toEqual(output)
    expect(commandFailed(output)).toBe(true)
    const odd = callOf(call({ tool: 'run_command', status: 'failed', preparedExecution: prepared, result: { output: { stdout: 'ok' } } }))
    expect(odd.kind === 'command' && odd.output).toBeUndefined()
  })

  it('reads a built-in call whose arguments miss the contract as any tool', () => {
    expect(callOf(call({ tool: 'update_plan', arguments: JSON.stringify({ plan: [{ step: 'a', status: 'weird' }] }) })).kind).toBe('tool')
    expect(callOf(call({ tool: 'Agent', arguments: '{"description": 1}' })).kind).toBe('tool')
    expect(callOf(call({ tool: 'Agent', arguments: 'not json' })).kind).toBe('tool')
  })

  it('names other tools by their title, then their name, with their server', () => {
    expect(callOf(call({ tool: 'mock__echo', server: 'mock', annotations: { title: 'Echo' } }))).toEqual({ kind: 'tool', name: 'Echo', server: 'mock' })
    expect(callOf(call({ tool: 'create_scheduled_job', server: 'cron' }))).toEqual({ kind: 'tool', name: 'create_scheduled_job', server: 'cron' })
  })

  it('reads the call an approval asks about', () => {
    const params = { threadId: 't', turnId: 'u', itemId: 'c', approvalId: 'a', server: '', tool: 'run_command', arguments: {}, availableDecisions: [], preparedExecution: prepared }
    expect(approvalCallOf(params).kind).toBe('command')
    expect(approvalCallOf({ ...params, tool: 'mock__echo', server: 'mock', preparedExecution: undefined })).toEqual({ kind: 'tool', name: 'mock__echo', server: 'mock' })
  })

  it('waits for approval only while pending', () => {
    const c = call({ approval: { approvalId: 'ap', askedAt: '', availableDecisions: ['accept', 'decline'] } })
    expect(waitsForApproval(c)).toBe(true)
    expect(waitsForApproval({ ...c, status: 'inProgress' })).toBe(false)
    expect(waitsForApproval({ ...c, approval: { approvalId: 'ap', askedAt: '', availableDecisions: ['accept', 'decline'], decision: 'accept' } })).toBe(false)
  })

  it('pairs questions with stored answers', () => {
    const args = JSON.stringify({ questions: [{ id: 'q', header: 'H', question: 'Which?' }] })
    const asked = call({ tool: 'request_user_input', status: 'inProgress', arguments: args, input: { request: {}, askedAt: '', answered: false } })
    expect(waitsForAnswer(asked)).toBe(true)
    expect(callOf(asked)).toEqual({ kind: 'question', questions: [{ id: 'q', header: 'H', question: 'Which?', answers: undefined }] })
    const answered = { ...asked, status: 'completed' as const, result: { output: { q: { answers: ['Go'] } } } }
    expect(waitsForAnswer(answered)).toBe(false)
    const read = callOf(answered)
    expect(read.kind === 'question' && read.questions[0]?.answers).toEqual(['Go'])
  })

  it('reads plans', () => {
    const c = call({ tool: 'update_plan', arguments: JSON.stringify({ plan: [{ step: 'a', status: 'in_progress' }] }) })
    expect(callOf(c)).toEqual({ kind: 'plan', plan: { plan: [{ step: 'a', status: 'in_progress' }] } })
  })

  it('reads the hub handing work out and looking at how things stand', () => {
    const start = call({ tool: 'start_conversation', status: 'completed', arguments: JSON.stringify({ workspace: 'w', title: 'Fix the build', message: 'm' }), result: { output: { conversation: 'th2', turn: 'u', queued: false } } })
    expect(callOf(start)).toEqual({ kind: 'handoff', handoff: { tool: 'start_conversation', args: { workspace: 'w', title: 'Fix the build', message: 'm' } }, output: { conversation: 'th2', turn: 'u', queued: false } })
    const args = { conversation: 'th2', connection: 'p/new' }
    expect(callOf(call({ tool: 'set_conversation_model', arguments: JSON.stringify(args) }))).toEqual({ kind: 'modelChange', args })
    expect(callOf(call({ tool: 'send_message', arguments: JSON.stringify({ ...args, message: 'continue' }), result: { output: { ...args, turn: 'u', queued: true } } }))).toMatchObject({ kind: 'handoff', output: { connection: 'p/new' } })
    expect(callOf(call({ tool: 'list_conversations', arguments: '{}' }))).toEqual({ kind: 'followup', tool: 'list_conversations' })
    // Arguments that are not the contract's are any tool's.
    expect(callOf(call({ tool: 'send_message', arguments: '{}' })).kind).toBe('tool')
  })

  it('reads a subagent task, the role it runs as and the thread its launch started', () => {
    const c = call({ tool: 'general-sub-agent', status: 'completed', arguments: JSON.stringify({ description: 'd', prompt: 'p' }), childThreadId: 'child', result: { output: { subagent: 'child', description: 'd', note: 'n' } } })
    expect(callOf(c)).toEqual({ kind: 'subagent', task: { description: 'd', prompt: 'p', role: 'general-sub-agent', threadId: 'child' } })
    const explore = call({ tool: 'explore-sub-agent', arguments: JSON.stringify({ description: 'd', prompt: 'p' }) })
    expect(callOf(explore)).toEqual({ kind: 'subagent', task: { description: 'd', prompt: 'p', role: 'explore-sub-agent', threadId: undefined } })
    const verify = call({ tool: 'verify-sub-agent', arguments: JSON.stringify({ description: 'd', prompt: 'p' }) })
    expect(callOf(verify)).toEqual({ kind: 'subagent', task: { description: 'd', prompt: 'p', role: 'verify-sub-agent', threadId: undefined } })
  })

  it('finds a subagent’s report by the call that launched it', () => {
    const launch = call({ tool: 'general-sub-agent', callId: 'call_0' })
    // Another launch a provider gave the same call id has a report of its own.
    const other = item('x', 8, { type: 'agentReport', callId: 'call_0', launchItemId: 'earlier' })
    const report = item('r', 9, { type: 'agentReport', callId: 'call_0', launchItemId: 'c', status: 'completed', result: { output: 'done' } })
    expect(reportOf([other, launch, report], launch)?.id).toBe('r')
    expect(reportOf([other, launch], launch)).toBeUndefined()
  })

  it('reads a call run in the background as it ran, from its report', () => {
    const output = { exit_code: 0, stdout: 'ok', stderr: '', truncated: false }
    const started = call({ id: 'c', tool: 'run_command', status: 'completed', taskId: 'task', result: { output: { task: 'task', note: 'runs in the background' } } })
    expect(asRan([started], started)).toMatchObject({ status: 'inProgress', result: undefined })
    const done = item('r', 9, { type: 'agentReport', launchItemId: 'c', taskId: 'task', status: 'completed', result: { output } })
    expect(asRan([started, done], started)).toMatchObject({ status: 'completed', result: { output } })
    const stopped = item('r', 9, { type: 'agentReport', launchItemId: 'c', taskId: 'task', status: 'failed', error: 'stopped with its turn' })
    expect(asRan([started, stopped], started)).toMatchObject({ status: 'failed', error: 'stopped with its turn', result: undefined })
    const plain = call({ id: 'p', tool: 'run_command', status: 'completed', result: { output } })
    expect(asRan([plain], plain)).toBe(plain)
  })


  it('reads read_file, glob and grep with their outputs', () => {
    const output = { path: 'a.go', text: '3\tfunc A() {}\n4\t}\n', startLine: 3, endLine: 4, totalLines: 4, size: 30 }
    const read = callOf(call({ tool: 'read_file', status: 'completed', arguments: JSON.stringify({ path: 'a.go', offset: 3 }), result: { output } }))
    expect(read).toEqual({ kind: 'read', args: { path: 'a.go', offset: 3 }, output })
    expect(read.kind === 'read' && read.output && readText(read.output)).toBe('func A() {}\n}\n')
    expect(callOf(call({ tool: 'glob', arguments: JSON.stringify({ pattern: '**/*.go' }) }))).toEqual({ kind: 'glob', args: { pattern: '**/*.go' }, output: undefined })
    expect(callOf(call({ tool: 'grep', arguments: JSON.stringify({ pattern: 'x', context: 99 }) })).kind).toBe('tool')
  })

  it('groups read calls next to each other, but not one that waits on the person', () => {
    const read = (id: string, seq: number, extra: Partial<ItemRow> = {}) =>
      item(id, seq, { type: 'toolCall', status: 'completed', tool: 'read_file', arguments: JSON.stringify({ path: id }), ...extra })
    const text = item('m', 3, { type: 'agentMessage', text: 'hi' })
    const asked = read('r5', 6, { status: 'pending', approval: { approvalId: 'ap', askedAt: '', availableDecisions: ['accept', 'decline'] } })
    const groups = groupReads([read('r1', 1), read('r2', 2), text, read('r3', 4), read('r4', 5), asked, read('r6', 7)])
    expect(groups.map((g) => (g.kind === 'item' ? g.item.id : g.items.map((i) => i.id).join('+')))).toEqual(['r1+r2', 'm', 'r3+r4', 'r5', 'r6'])
  })

  it('reads tools the contract does not type as generic calls', () => {
    const search = call({ tool: 'memory_search', server: 'memory', arguments: JSON.stringify({ query: 'tabs' }) })
    expect(callOf(search)).toEqual({ kind: 'tool', name: 'memory_search', server: 'memory' })
  })
})

describe('turnTasks', () => {
  const plan = (id: string, seq: number, step: string, status: ItemRow['status'] = 'completed') =>
    item(id, seq, { type: 'toolCall', server: 'plan', tool: 'update_plan', status, arguments: JSON.stringify({ plan: [{ step, status: 'in_progress' }] }) })
  const launch = (id: string, seq: number, step_id?: string) =>
    item(id, seq, { type: 'toolCall', tool: 'explore-sub-agent', childThreadId: id + '-thread', arguments: JSON.stringify({ step_id, description: 'source', prompt: 'check it' }) })
  const active = turn('u1', 'inProgress')

  it('shows planned assignments before launch, then updates each row by ID through retry and acceptance', () => {
    const steps = ['a', 'b'].map((id) => ({ id, owner: 'explore', step: 'source', status: 'pending' }))
    const items: ItemRow[] = [{ ...plan('p', 1, ''), arguments: JSON.stringify({ plan: steps }) }]
    const read = (partial = false) => turnTasks(timelineFromPage(page(items, [active], partial)))!
    expect(read().assigned.get('a')).toEqual({ status: 'planned' })
    expect(read(true).assigned.get('a')).toEqual({ status: 'unknown' })
    items.push(launch('one', 2, 'a'), launch('two', 3, 'b'), item('r', 4, { type: 'agentReport', launchItemId: 'two', status: 'failed' }))
    expect(read().delegated).toEqual([])
    expect(read().assigned.get('a')).toEqual({ threadId: 'one-thread', status: 'pending' })
    expect(read().assigned.get('b')).toEqual({ threadId: 'two-thread', status: 'failed' })
    items.push(launch('retry', 5, 'b'), item('result', 6, { type: 'agentReport', launchItemId: 'retry' }))
    expect(read().assigned.get('b')).toEqual({ threadId: 'retry-thread', status: 'reported' })
    items.push({ ...plan('p2', 7, ''), arguments: JSON.stringify({ plan: [{ ...steps[1], status: 'completed' }, steps[0]] }) })
    expect(read().assigned.get('b')).toEqual({ threadId: 'retry-thread', status: 'completed' })
    expect(read().assigned.get('a')?.status).toBe('pending')
  })

  it('keeps the last valid plan and matches same-title launches by ID across updates and a steer', () => {
    const items = [
      plan('p1', 1, 'first'), launch('a', 2), launch('b', 3), plan('p2', 4, 'integrate'),
      plan('p3', 5, 'declined', 'declined'), plan('p4', 6, 'refused', 'failed'),
      { ...plan('external', 7, 'other'), server: 'other' }, item('steer', 8, { type: 'userMessage' }),
      item('report-b', 9, { type: 'agentReport', launchItemId: 'b', status: 'failed' }),
    ]
    const tasks = turnTasks(timelineFromPage(page(items, [active, turn('next', 'queued')])))!
    expect(tasks.current?.item.id).toBe('p2')
    expect(tasks.beforeSteer).toBe(true)
    expect(tasks.delegated).toMatchObject([
      { id: 'a', threadId: 'a-thread', title: 'source', status: 'pending' },
      { id: 'b', threadId: 'b-thread', title: 'source', status: 'failed' },
    ])
    items.push(plan('p5', 10, 'revise'), item('report-a', 11, { type: 'agentReport', launchItemId: 'a' }))
    const updated = turnTasks(timelineFromPage(page(items, [active])))!
    expect(updated.beforeSteer).toBe(false)
    expect(updated.delegated[0]?.status).toBe('reported')
    expect(updated.current?.plan.plan[0]).toMatchObject({ step: 'revise', status: 'in_progress' })
  })

  it('has assignments without a plan and does not include failed launches or background commands', () => {
    const t = timelineFromPage(page([
      { ...launch('a', 1), arguments: undefined }, { ...launch('b', 2), status: 'failed' },
      item('c', 3, { type: 'toolCall', taskId: 'bg' }),
    ], [active]))
    expect(turnTasks(t)?.current).toBeUndefined()
    expect(turnTasks(t)?.delegated).toMatchObject([{ id: 'a', title: 'explore-sub-agent', status: 'pending' }])
  })

  it('shows the ended record only while idle, never in a new turn', () => {
    const t = timelineFromPage(page([plan('p1', 1, 'old'), launch('a', 2)], [turn('u1')]))
    expect(turnTasks(t)).toMatchObject({ historical: true, delegated: [{ status: 'unreported' }] })
    const next = turnTasks(upsertTurn(t, turn('u2', 'inProgress')))
    expect(next).toMatchObject({ historical: false, delegated: [] })
    expect(next?.current).toBeUndefined()
  })

  it('reconnects a paged-out launch to its loaded report', () => {
    const t = timelineFromPage(page([item('r', 3, { type: 'agentReport', launchItemId: 'a' })], [active], true))
    expect(turnTasks(t)?.delegated).toEqual([])
    expect(turnTasks(prependPage(t, page([launch('a', 2)], [active])))?.delegated).toMatchObject([{ status: 'reported' }])
  })
})

describe('context', () => {
  const stats = { model: 'm', budgetTokens: 1000, compactAtTokens: 800, systemTokens: 100, messagesTokens: 250, memoryTokens: 50, toolsTokens: 150, estimatedTokens: 500 }

  it('scales the estimated parts to the calibrated total', () => {
    const u = contextUse({ ...stats, calibratedTokens: 600 })
    expect(u).toEqual({ used: 600, budget: 1000, compactAt: 800, system: 120, tools: 180, memory: 60, messages: 240, calibrated: true })
    expect(contextUse({ ...stats, calibratedTokens: 500 }).calibrated).toBe(false)
  })

  const usage = { inputTokens: 400, cachedInputTokens: 100, cacheWriteInputTokens: 0, outputTokens: 20 }
  const withResponses = (responses: [string, ContextStats][]): TurnRow => ({ ...turn('u1'), responses: responses.map(([id, contextStats]) => ({ id, usage, contextStats })) })

  it("reads one call per turn response at its first item, and skips compactions for the latest", () => {
    const t = timelineFromPage(
      page(
        [
          item('mem', 1, { type: 'memoryContext', memory: [{ id: 'x', scope: 'global', text: 'likes tea' }] }),
          item('think', 2, { type: 'reasoning', responseId: 'r1' }),
          item('a', 3, { responseId: 'r1' }),
          item('tool', 4, { type: 'toolCall', responseId: 'r2' }),
          item('c', 5, { type: 'contextCompaction', responseId: 'r3' }),
          item('err', 6, { type: 'error' }),
        ],
        [withResponses([['r1', stats], ['r2', stats], ['r3', { ...stats, estimatedTokens: 900 }]])],
      ),
    )
    const calls = modelCalls(t)
    expect(calls.map((c) => [c.itemId, c.kind])).toEqual([
      ['think', 'response'],
      ['tool', 'response'],
      ['c', 'compaction'],
    ])
    expect(calls[0]!.usage).toEqual(usage)
    expect(latestContextCall(calls)?.itemId).toBe('tool')
  })

  it("reads a call's memory from the snapshot it was sent with", () => {
    const tea = { id: 'x', scope: 'global' as const, text: 'likes tea' }
    const tabs = { id: 'y', scope: 'workspace' as const, workspaceId: 'w', text: 'uses tabs' }
    const t = timelineFromPage(
      page(
        [
          item('mem', 1, { type: 'memoryContext', memory: [tea, tabs] }),
          item('a', 2, { responseId: 'ra' }),
          item('c', 3, { type: 'contextCompaction', responseId: 'rc' }),
          item('mem2', 4, { type: 'memoryContext', memory: [tabs] }),
          item('b', 5, { responseId: 'rb' }),
          item('d', 6, { responseId: 'rd' }),
          item('e', 7, { responseId: 're' }),
        ],
        [
          withResponses([
            ['ra', { ...stats, globalMemory: { tokens: 10, ids: ['x'] }, localMemory: { tokens: 40, ids: ['y'] } }],
            ['rc', stats],
            ['rb', { ...stats, globalMemory: { tokens: 0, ids: [] }, localMemory: { tokens: 40, ids: ['y'] } }],
            ['rd', stats],
            ['re', { ...stats, calibratedTokens: 250, localMemory: { tokens: 40, ids: ['y'] } }],
          ]),
        ],
      ),
    )
    const [a, , b, d, e] = modelCalls(t)
    expect(promptMemory(t, a!)).toEqual({
      global: { tokens: 10, ids: ['x'], entries: [tea] },
      local: { tokens: 40, ids: ['y'], entries: [tabs] },
    })
    expect(promptMemory(t, b!)).toEqual({ global: undefined, local: { tokens: 40, ids: ['y'], entries: [tabs] } })
    expect(promptMemory(t, d!)).toBeUndefined()
    expect(promptMemory(t, e!)?.local?.tokens).toBe(20)
    // The snapshot is in a part of the thread not loaded.
    const tail = { ...t, items: t.items.slice(1, 2), hasMore: true }
    expect(promptMemory(tail, modelCalls(tail)[0]!)?.global?.entries).toBeUndefined()
  })
})

describe('elapsed and span', () => {
  const now = Date.parse('2026-10-27T12:00:00Z')
  const at = (s: number) => new Date(now - s * 1000).toISOString()
  it('rounds to the unit a list shows, into the past or the future', () => {
    expect(elapsed(at(30), now)).toEqual({ unit: 'now' })
    expect(elapsed(at(-30), now)).toEqual({ unit: 'soon' })
    expect(elapsed(at(300), now)).toEqual({ unit: 'minute', n: 5, future: false })
    expect(elapsed(at(-7200), now)).toEqual({ unit: 'hour', n: 2, future: true })
    expect(elapsed(at(3 * 86400), now)).toEqual({ unit: 'day', n: 3, future: false })
    expect(elapsed(at(-60 * 86400), now)).toEqual({ unit: 'day', n: 60, future: true })
    expect(elapsed(at(60 * 86400), now)).toEqual({ unit: 'date', at: now - 60 * 86400 * 1000 })
    expect(elapsed('not a time', now)).toBeUndefined()
  })
  it('splits a duration the way it is shown', () => {
    const start = new Date(now).toISOString()
    const end = (ms: number) => new Date(now + ms).toISOString()
    expect(span(start, end(250))).toEqual({ ms: 250 })
    expect(span(start, end(3400))).toEqual({ s: 3.4, digits: 1 })
    expect(span(start, end(42_000))).toEqual({ s: 42, digits: 0 })
    expect(span(start, end(74_000))).toEqual({ m: 1, s: 14 })
    expect(span(start, end(-1))).toBeUndefined()
  })
})

describe('schedules', () => {
  it('writes each schedule as a five-field spec and reads it back', () => {
    const all: Schedule[] = [
      { every: 'hour', minute: 15 },
      { every: 'day', hour: 9, minute: 29 },
      { every: 'weekday', hour: 18, minute: 0 },
      { every: 'week', day: 0, hour: 8, minute: 5 },
      { every: 'month', date: 31, hour: 23, minute: 59 },
      { every: 'year', month: 6, date: 1, hour: 9, minute: 0 },
    ]
    expect(all.map(cronSpec)).toEqual(['15 * * * *', '29 9 * * *', '0 18 * * 1-5', '5 8 * * 0', '59 23 31 * *', '0 9 1 6 *'])
    for (const s of all) expect(scheduleOf(cronSpec(s))).toEqual(s)
  })
  it('writes a one-time task as its date’s yearly schedule', () => {
    expect(cronSpec(onceAt(new Date(2026, 10, 2, 9, 30)))).toBe('30 9 2 11 *')
  })
  it('reads descriptors, and leaves specs it cannot describe', () => {
    expect(scheduleOf('@daily')).toEqual({ every: 'day', hour: 0, minute: 0 })
    expect(scheduleOf('@weekly')).toEqual({ every: 'week', day: 0, hour: 0, minute: 0 })
    expect(scheduleOf('@yearly')).toEqual({ every: 'year', month: 1, date: 1, hour: 0, minute: 0 })
    for (const spec of ['*/5 * * * *', '0 9 * * 1,3', '0 9 1 6 1', '0 9 * 6 *', '0 9 1 13 *', '0 9 1 * 1', '0 9 * * 7', '60 9 * * *', '0 9 * *']) {
      expect(scheduleOf(spec)).toBeUndefined()
    }
  })
})

