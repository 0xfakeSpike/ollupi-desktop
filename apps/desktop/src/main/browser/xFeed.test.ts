import type { Page } from 'playwright-core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkTimeline, inspectTimeline, postsFromSnapshot, readTimeline } from './xFeed'

const home = 'https://x.com/home'
const empty = { posts: [], articles: 1, timestamps: 0, links: 0, bodies: 0, busy: false, login: false }
const loaded = { ...empty, posts: [{ id: '123', author: 'alice', text: 'hello', photos: 0 }] }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('X timeline', () => {
  it('only accepts the secure home timeline, including its query string', () => {
    expect(() => checkTimeline('https://x.com/home?lang=en')).not.toThrow()
    for (const url of ['https://x.com/messages', 'https://x.com/i/flow/login', 'https://x.com.example/home', 'http://x.com/home', '']) {
      expect(() => checkTimeline(url)).toThrow()
    }
  })

  it('accepts permalinks with or without a time and ignores quoted text and images', () => {
    const quoted = { parentElement: { closest: () => ({}) }, innerText: 'someone else' }
    const row = (origin: string, pathname: string, dateTime?: string) => {
      const root = {
        contains: () => true, closest: () => null, querySelector: () => null,
        querySelectorAll: (selector: string) => {
          if (selector === 'a[href]') return []
          if (selector.startsWith('img')) return [quoted]
          if (selector.includes('tweetText')) return []
          return [{ innerText: 'hello' }, quoted]
        },
      }
      return {
        origin, pathname,
        closest: (selector: string) => selector.startsWith('article') ? root : null,
        querySelector: () => dateTime ? { dateTime } : null,
      }
    }
    vi.stubGlobal('location', new URL(home))
    const post = row('https://x.com', '/alice/status/123', '2026-12-13')
    vi.stubGlobal('document', {
      querySelector: () => null,
      querySelectorAll: () => [post, post, row('https://x.com', '/alice/status/456'), row('https://x.com', '/i/status/999'), row('https://example.test', '/bob/status/5'), row('https://x.com', '/messages')],
    })
    expect(inspectTimeline().posts).toEqual([
      { ...loaded.posts[0], published: '2026-12-13' }, { ...loaded.posts[0], id: '456' },
    ])
  })

  const snapshot = `- article "Alice @alice 4h hello Quote Bob" [ref=e1]:
  - link "@alice" [ref=e2]:
    - /url: /alice
  - link "4h" [ref=e3]:
    - /url: /alice/status/123
  - button "More" [ref=e4]
  - generic [ref=e5]: hello
  - generic "Quote Bob" [ref=e6]:
    - link "@bob":
      - /url: /bob/status/456
    - generic: quoted
- complementary:
  - generic: unrelated`

  it('reads a snapshot when 21 mounted articles yield no structured posts', async () => {
    const page = { url: () => home, evaluate: async () => ({ ...empty, articles: 21 }), ariaSnapshot: async () => snapshot }
    expect(await readTimeline(page as unknown as Page, false)).toEqual(loaded.posts)
    expect(postsFromSnapshot(snapshot.replace('/alice/status', '/i/web/status'))).toEqual(loaded.posts)
    for (const link of ['https://example.com/alice/status/123', '/bob/status/123', '/alice/status/new', '/messages']) {
      expect(postsFromSnapshot(snapshot.replace('/alice/status/123', link))).toEqual([])
    }
    expect(postsFromSnapshot(snapshot.replace('  - link "4h"', '  - generic [ref=e9]: Ad\n  - link "4h"'))).toEqual([])
    expect(postsFromSnapshot(snapshot.repeat(2))).toEqual(loaded.posts)
  })

  it('retains the photo indexes in snapshots even with unloaded media and excludes quotes', () => {
    const links = [1, 2, 3].map(i => `  - link [ref=e${i}]:
    - /url: /alice/status/123/photo/${i}?x=1`).join('\n')
    const feed = snapshot.replace('  - generic "Quote', links + '\n  - link [ref=e9]:\n    - /url: /bob/status/321/photo/4\n  - generic "Quote')
    expect(postsFromSnapshot(feed)).toEqual([{ ...loaded.posts[0], photos: 3 }])
    expect(postsFromSnapshot(feed.replace('  - generic [ref=e5]: hello', ''))).toEqual([{ ...loaded.posts[0], text: '', photos: 3 }])
  })

  it('checks the tab again after taking a snapshot', async () => {
    let url = home
    const page = { url: () => url, evaluate: async () => empty, ariaSnapshot: async () => {
      url = 'https://x.com/messages'
      return snapshot
    } }
    await expect(readTimeline(page as unknown as Page, false)).rejects.toThrow('home timeline')
  })

  it('scrolls past an unreadable first screen', async () => {
    const evaluate = vi.fn().mockResolvedValueOnce(empty).mockResolvedValueOnce(undefined).mockResolvedValueOnce(loaded)
    const page = { url: () => home, evaluate, ariaSnapshot: async () => '' } as unknown as Page
    expect(await readTimeline(page, true)).toEqual(loaded.posts)
    expect(evaluate).toHaveBeenCalledTimes(3)
  })

  it('waits for content after an empty shell mounts', async () => {
    const evaluate = vi.fn().mockResolvedValueOnce(empty).mockResolvedValueOnce(loaded)
    const page = { url: () => home, evaluate, ariaSnapshot: async () => '' } as unknown as Page
    expect(await readTimeline(page, false)).toEqual(loaded.posts)
    expect(evaluate).toHaveBeenCalledTimes(2)
  })

  it('distinguishes a sign-in prompt from a browser error or unrecognised markup', async () => {
    const evaluate = vi.fn().mockResolvedValueOnce({ ...empty, login: true })
      .mockRejectedValueOnce(new Error('target closed')).mockResolvedValue(empty)
    const page = { url: () => home, evaluate, ariaSnapshot: async () => '' } as unknown as Page
    await expect(readTimeline(page, false)).rejects.toThrow('sign-in prompt')
    await expect(readTimeline(page, false)).rejects.toThrow('target closed')
    vi.useFakeTimers({ toFake: ['Date'] })
    const pending = readTimeline(page, false)
    vi.setSystemTime(Date.now() + 16000)
    await expect(pending).rejects.toThrow('articles=1, status timestamps=0')
  })

  it('rejects navigation away from Home during a read', async () => {
    const url = vi.fn().mockReturnValueOnce(home).mockReturnValue('https://x.com/messages')
    const page = { url, evaluate: async () => loaded } as unknown as Page
    await expect(readTimeline(page, false)).rejects.toThrow('home timeline')
  })
})
