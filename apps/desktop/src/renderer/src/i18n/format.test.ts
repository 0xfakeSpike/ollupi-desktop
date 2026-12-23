import { describe, expect, it } from 'vitest'
import type { Messages } from '.'
import { clockTime, shortTime, workspaceCaption, workspaceSource } from './format'
import * as common from './messages/common'
import * as shell from './messages/shell'

const en = { common: common.en, shell: shell.en } as Messages
const zh = { common: common.zh, shell: shell.zh } as Messages
// Local times, so the day boundaries are the reader's own.
const now = new Date(2026, 10, 13, 9, 30)
const at = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo, d, h, mi).toISOString()

describe('workspaceSource', () => {
  it('keeps the source in the caption used for a draft, without adding it to scratch', () => {
    const local = { kind: 'project', name: 'demo' } as const
    expect(workspaceCaption(zh, local)).toBe('demo · 本地')
    expect(workspaceCaption(zh, { ...local, githubUrl: 'https://github.com/team/demo.git' })).toBe('demo · @team')
    expect(workspaceCaption(en, { kind: 'scratch', name: 'hidden' })).toBe(en.shell.sidebar.scratch)
  })
  it('distinguishes repositories with the same name across owners and transports', () => {
    expect(workspaceSource(en, { kind: 'project', githubUrl: 'https://github.com/Me/demo' })).toBe('@Me')
    expect(workspaceSource(zh, { kind: 'project', githubUrl: 'git@github.com:my-org/demo.git' })).toBe('@my-org')
  })
  it('labels only unlinked projects as local', () => {
    expect(workspaceSource(en, { kind: 'project' })).toBe('Local')
    expect(workspaceSource(zh, { kind: 'project', githubUrl: '' })).toBe('本地')
    expect(workspaceSource(en, { kind: 'scratch' })).toBe('')
    expect(workspaceSource(en, { kind: 'project', githubUrl: 'invalid' })).toBe('GitHub')
  })
})

describe('clockTime', () => {
  it('says only the time today', () => {
    expect(clockTime(en, 'en', at(2026, 10, 13, 8, 5), now)).toBe('08:05')
  })
  it('says yesterday and the time', () => {
    expect(clockTime(en, 'en', at(2026, 10, 12, 23, 59), now)).toBe('Yesterday 23:59')
    expect(clockTime(zh, 'zh-CN', at(2026, 10, 12, 14, 32), now)).toBe('昨天 14:32')
  })
  it('says the day this year, and the year before that', () => {
    expect(clockTime(zh, 'zh-CN', at(2026, 10, 1, 7, 0), now)).toBe('11月1日 07:00')
    expect(clockTime(en, 'en', at(2025, 11, 31, 18, 45), now)).toBe('Dec 31, 2025 18:45')
  })
  it('says nothing for a time it cannot read', () => {
    expect(clockTime(en, 'en', 'not a time', now)).toBe('')
  })
})

describe('shortTime', () => {
  it('says how long ago in a few characters', () => {
    expect(shortTime(zh, 'zh-CN', at(2026, 10, 12, 13, 30), now.getTime())).toBe('20小时')
    expect(shortTime(en, 'en', at(2026, 10, 10, 9, 30), now.getTime())).toBe('3d')
    expect(shortTime(zh, 'zh-CN', new Date(now.getTime() - 30_000).toISOString(), now.getTime())).toBe('刚刚')
  })
  it('says the month and day past a month', () => {
    expect(shortTime(zh, 'zh-CN', at(2026, 8, 3, 9, 0), now.getTime())).toBe('9/3')
  })
})
