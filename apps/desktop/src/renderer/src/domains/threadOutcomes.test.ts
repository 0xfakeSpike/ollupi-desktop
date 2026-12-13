import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearOutcomes, readOutcome, rememberOutcome, useOutcomes } from './threadOutcomes'

const call = vi.hoisted(() => vi.fn())
vi.mock('../gateway/connection', () => ({ gateway: () => ({ call }) }))

const row = { id: 'a', repliedAt: '2026-12-13T06:00:01Z' }
const failed = { threadId: row.id, completedAt: row.repliedAt, status: 'failed' } as const
const page = { thread: row, turns: [failed] }

describe('last reply indicators', () => {
  afterEach(() => {
    clearOutcomes()
    call.mockReset()
  })

  it('shares a single read for the sidebar and todos, and caches only the result', async () => {
    call.mockResolvedValue(page)
    await Promise.all([readOutcome(row), readOutcome(row)])
    await readOutcome(row)
    expect(call).toHaveBeenCalledTimes(1)
    expect(call).toHaveBeenCalledWith('thread/read', { threadId: row.id, limit: 1 }, expect.any(Number))
    expect(useOutcomes.getState().a).toEqual({ at: row.repliedAt, failed: true })
  })

  it.each(['completed', 'interrupted'] as const)('a live %s reply supersedes an older failure in flight', async (status) => {
    call.mockResolvedValue(page)
    const old = readOutcome(row)
    const completedAt = '2026-12-13T06:00:02Z'
    rememberOutcome({ ...failed, status, completedAt })
    await old
    expect(useOutcomes.getState().a).toEqual({ at: completedAt, failed: false })
  })

  it('ignores unrelated turns, transport failures and stale results after switching profiles', async () => {
    call.mockResolvedValueOnce({ ...page, turns: [{ ...failed, completedAt: 'older' }] })
      .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page)
    await readOutcome(row)
    await readOutcome(row)
    expect(useOutcomes.getState().a).toBeUndefined()
    const old = readOutcome(row)
    clearOutcomes()
    await old
    expect(useOutcomes.getState().a).toBeUndefined()
  })
})
