import { describe, expect, it } from 'vitest'
import type { UsageRow } from '@ollupi/protocol'
import { buildUsage, selectedRange, tokensOf, usageRange } from './usage'

const row = (
  key: string,
  inputTokens = 0,
  outputTokens = 0,
  cachedInputTokens = 0,
  cacheWriteInputTokens = 0,
  provider?: string,
  calls = 1,
): UsageRow => ({
  key,
  ...(provider && { provider }),
  calls,
  inputTokens,
  outputTokens,
  cachedInputTokens,
  cacheWriteInputTokens,
})

describe('usage', () => {
  it('counts a call as its input and output, the input already holding what was cached', () => {
    expect(tokensOf(row('d', 100, 20, 60, 10))).toBe(120)
  })

  it('asks for the last days in the reader’s clock, today included', () => {
    const now = new Date(2026, 10, 21, 15, 30)
    const period = usageRange(3, now)
    expect(period.keys).toEqual(['2026-11-19', '2026-11-20', '2026-11-21'])
    expect(period.from).toBe(new Date(2026, 10, 19).toISOString())
    expect(period.to).toBe(new Date(2026, 10, 22).toISOString())
    expect(period.offsetMinutes).toBe(-now.getTimezoneOffset())
  })

  it('covers today and the calendar month through today, including leap days', () => {
    const now = new Date(2024, 1, 29, 15)
    expect(selectedRange('today', '', '', now)?.keys).toEqual(['2024-02-29'])
    expect(selectedRange('month', '', '', now)?.keys).toEqual(usageRange(29, now).keys)
    expect(selectedRange('month', '', '', new Date(2024, 2, 1))?.keys).toEqual(['2024-03-01'])
  })

  it('includes both chosen local dates and handles the year boundary', () => {
    const range = selectedRange('custom', '2024-12-31', '2025-01-01', new Date(2025, 1, 1))
    expect(range?.keys).toEqual(['2024-12-31', '2025-01-01'])
    expect(range?.from).toBe(new Date(2024, 11, 31).toISOString())
    expect(range?.to).toBe(new Date(2025, 0, 2).toISOString())
  })

  it('rejects incomplete, impossible, reversed or future dates before querying', () => {
    const now = new Date(2025, 2, 1)
    for (const start of ['', '2025-02-29', '2025-03-02']) {
      expect(selectedRange('custom', start, '2025-03-01', now)).toBeUndefined()
    }
    expect(selectedRange('custom', '2025-03-01', '2025-03-02', now)).toBeUndefined()
  })

  it('gives every day of the period a row, a quiet day all zeroes', () => {
    const keys = ['2026-11-19', '2026-11-20', '2026-11-21']
    const usage = buildUsage(3, keys, [[row('2026-11-21', 30, 5)], [], [], []])
    expect(usage.day.map((d) => d.key)).toEqual(keys)
    expect(usage.day[0]).toEqual({ key: '2026-11-19', calls: 0, inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, cacheWriteInputTokens: 0 })
    expect(usage.day[2]).toEqual(row('2026-11-21', 30, 5))
  })

  it('adds the parts into one total without counting the cached input twice', () => {
    const keys = ['2026-11-20', '2026-11-21']
    const usage = buildUsage(2, keys, [
      [row('2026-11-20', 40, 10, 15, 5), row('2026-11-21', 60, 20, 30, 10)],
      [row('w1', 100, 30, 45, 15)],
      [],
      [row('m1', 100, 30, 45, 15)],
    ])
    expect(usage.totals).toEqual({ input: 100, cached: 45, cacheWrite: 15, output: 30, total: 130 })
  })

  it('lists workspaces, APIs and models busiest first', () => {
    const usage = buildUsage(1, ['2026-11-21'], [
      [row('2026-11-21', 10, 1)],
      [row('small', 5), row('big', 50), row('mid', 20)],
      [row('pharos', 15, 2), row('deepseek', 5)],
      [row('m', 15, 2, 0, 0, 'pharos'), row('m', 5, 0, 0, 0, 'deepseek')],
    ])
    expect(usage.workspace.map((r) => r.key)).toEqual(['big', 'mid', 'small'])
    expect(usage.provider.map((r) => r.key)).toEqual(['pharos', 'deepseek'])
    // A tie keeps a stable order, so the list does not jump about.
    expect(usage.model.map((r) => r.key)).toEqual(['m', 'm'])
  })

  it('keeps one model served by two APIs apart', () => {
    const usage = buildUsage(1, ['2026-11-21'], [
      [row('2026-11-21', 20, 5)],
      [],
      [row('pharos', 15, 2), row('deepseek', 5, 3)],
      [row('m', 15, 2, 0, 0, 'pharos'), row('m', 5, 3, 0, 0, 'deepseek')],
    ])
    expect(usage.model.map((r) => [r.provider, r.key, tokensOf(r)])).toEqual([
      ['pharos', 'm', 17],
      ['deepseek', 'm', 8],
    ])
  })
})
