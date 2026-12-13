import { describe, expect, it, vi } from 'vitest'
import { checkTimeline, timelinePosts } from './xFeed'

describe('X timeline', () => {
  it('only accepts the secure home timeline, including its query string', () => {
    expect(() => checkTimeline('https://x.com/home?lang=en')).not.toThrow()
    for (const url of ['https://x.com/messages', 'https://x.com/i/flow/login', 'https://x.com.example/home', 'http://x.com/home']) {
      expect(() => checkTimeline(url)).toThrow()
    }
  })

  it('anchors posts to their date link, excluding duplicates and unrelated origins', () => {
    function row(origin: string, path: string) {
      return {
        querySelector: () => ({ dateTime: '2026-12-13', closest: () => ({ origin, pathname: path }) }),
        querySelectorAll: (selector: string) => selector.includes('tweetText') ? [{ innerText: 'hello' }] : [{}],
      }
    }
    vi.stubGlobal('location', new URL('https://x.com/home'))
    const post = row('https://x.com', '/alice/status/1234567890123456789')
    vi.stubGlobal('document', {querySelectorAll: () => [post, post, row('https://example.test', '/bob/status/5'), row('https://x.com', '/messages')]})
    try {
      expect(timelinePosts()).toEqual([{ id: '1234567890123456789', author: 'alice', published: '2026-12-13', text: 'hello', photos: 1 }])
    } finally { vi.unstubAllGlobals() }
  })
})
