import type { Page } from 'playwright-core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkTimeline, inspectTimeline, readTimeline } from './xFeed'

const home = 'https://x.com/home'
const empty = { posts: [], articles: 1, timestamps: 0, busy: false, login: false }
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

  it('anchors each post to its own timestamp and ignores quoted text and images', () => {
    const quoted = { parentElement: { closest: () => ({}) }, innerText: 'someone else' }
    const row = (origin: string, pathname: string) => {
      const root = {
        contains: () => true,
        querySelectorAll: (selector: string) => {
          if (selector.startsWith('img')) return [quoted]
          if (selector.includes('tweetText')) return []
          return [{ innerText: 'hello' }, quoted]
        },
      }
      const anchor = { origin, pathname, closest: () => root }
      return { dateTime: '2026-12-13', closest: () => anchor }
    }
    vi.stubGlobal('location', new URL(home))
    const post = row('https://x.com', '/alice/status/123')
    vi.stubGlobal('document', {
      querySelector: () => null,
      querySelectorAll: () => [post, post, row('https://example.test', '/bob/status/5'), row('https://x.com', '/messages')],
    })
    expect(inspectTimeline().posts).toEqual([{ ...loaded.posts[0], published: '2026-12-13' }])
  })

  it('waits for content after an empty shell mounts', async () => {
    const evaluate = vi.fn().mockResolvedValueOnce(empty).mockResolvedValueOnce(loaded)
    const page = { url: () => home, evaluate } as unknown as Page
    expect(await readTimeline(page, false)).toEqual(loaded.posts)
    expect(evaluate).toHaveBeenCalledTimes(2)
  })

  it('distinguishes a sign-in prompt from a browser error or unrecognised markup', async () => {
    const evaluate = vi.fn().mockResolvedValueOnce({ ...empty, login: true })
      .mockRejectedValueOnce(new Error('target closed')).mockResolvedValue(empty)
    const page = { url: () => home, evaluate } as unknown as Page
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
