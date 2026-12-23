import type { TurnGroup } from '@ollupi/core'
import type { ItemRow, TurnRow } from '@ollupi/protocol'
import { describe, expect, it } from 'vitest'
import { instructionOf, scheduledRuns } from './scheduledRuns'

const at = '2026-12-23T12:00:00Z'

function run(id: string, turn: Partial<TurnRow> = {}, step?: Partial<ItemRow>): TurnGroup {
  const item = (type: ItemRow['type'], seq: number, extra: Partial<ItemRow>): ItemRow => ({
    id: `${id}-${seq}`, turnId: id, seq, updated: seq, type, status: 'completed', startedAt: at, completedAt: at, ...extra,
  })
  return {
    turn: {
      id, threadId: 'thread', cronJobId: 'check', agent: 'full-main-agent', model: { name: 'm', connection: 'm' },
      status: 'completed', queuedAt: at, completedAt: at, responses: [],
      usage: { inputTokens: 1, cachedInputTokens: 0, cacheWriteInputTokens: 0, outputTokens: 1 }, ...turn,
    },
    items: [
      item('userMessage', 1, { text: 'Check status' }),
      ...(step ? [item('toolCall', 2, { responseId: id + '-tool', ...step })] : []),
      item('agentMessage', 3, { responseId: id + '-answer', text: 'OK' }),
    ],
  }
}

const read = (text: string, end = 1): Partial<ItemRow> => ({
  tool: 'read_file', arguments: '{"path":"status.txt"}',
  result: { output: { path: 'status.txt', text, startLine: 1, endLine: end, totalLines: 1, size: 4 } },
})

describe('scheduled runs in a timeline', () => {
  it('retains original items and order and folds only adjacent identical results', () => {
    const history = ['a', 'b', 'c', 'd', 'e'].map((id) => run(id, {}, read('1\tOK')))
    history[2]!.items.at(-1)!.text = 'Link unavailable'
    const groups = scheduledRuns(history)
    expect(groups.map((g) => g.length)).toEqual([2, 1, 2])
    expect(groups.flat()).toEqual(history)
    expect(groups[0]![0]).toBe(history[0])
  })

  it('separates changed or incomplete instructions, different environments and interrupted runs', () => {
    const changed = run('c')
    changed.items[0]!.text = 'Check all'
    const partial = run('d')
    partial.items.shift()
    expect(scheduledRuns([run('a'), run('b'), run('c')], 'a').map((g) => g.length)).toEqual([1, 2])
    for (const other of [
      changed, partial, run('e', { threadId: 'other' }), run('f', { cronJobId: 'other' }), run('g', { cronJobId: undefined }),
      run('h', { status: 'failed' }), run('i', { status: 'interrupted' }), run('j', { error: 'failed' }),
      run('k', { model: { connection: 'other', name: 'm' } }), run('l', { completedAt: undefined }),
    ]) {
      expect(scheduledRuns([run('a'), other, run('b')])).toHaveLength(3)
    }
  })

  it('does not treat equal exit codes, files, prompts, approvals or incomplete reads as equal outcomes', () => {
    const steps: Partial<ItemRow>[] = [
      { tool: 'run_command', result: { output: { exit_code: 0 } } },
      { tool: 'write_file' }, { type: 'userMessage', text: 'and check this' }, { type: 'error' }, { type: 'notice' },
      { ...read('1\tOK'), status: 'pending' }, { ...read('1\tOK'), status: 'failed' },
      { ...read('1\tOK'), approval: { approvalId: 'p', askedAt: at, availableDecisions: ['accept'], decision: 'accept' } },
      { ...read('1\tOK'), taskId: 'background' }, { ...read('1\tOK'), server: 'external' },
      { ...read('1\tOK'), result: { ...read('1\tOK').result!, artifacts: [{ name: 'a', kind: 'file', content: 'changed' }] } },
      read('1\tOK', 0),
    ]
    for (const step of steps) expect(scheduledRuns([run('a', {}, step), run('b', {}, step)])).toHaveLength(2)
    expect(scheduledRuns([run('a', {}, read('new')), run('b', {}, read('old'))])).toHaveLength(2)
  })

  it('keeps messages with files or another sender outside the instruction toggle', () => {
    const original = run('a')
    expect(instructionOf(original)).toBe(original.items[0])
    original.items[0]!.sentByThreadId = 'parent'
    expect(instructionOf(original)).toBeUndefined()
    original.items[0]!.sentByThreadId = undefined
    original.items[0]!.attachments = [{ id: 'file', kind: 'image', name: 'a.png', size: 12, mimeType: 'image/png', file: 'a.png', tokens: 3 }]
    expect(instructionOf(original)).toBeUndefined()
  })
})
