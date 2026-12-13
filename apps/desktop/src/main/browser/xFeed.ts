import type { Page } from 'playwright-core'

export interface XPost {
  id: string
  author: string
  text: string
  published?: string
  photos: number
}

export function checkTimeline(address: string): void {
  const url = new URL(address)
  if (url.origin !== 'https://x.com' || !/^\/home\/?$/.test(url.pathname)) {
    throw new Error('Open the X home timeline. If prompted, sign in or complete verification in the built-in browser.')
  }
}

// Executed inside Playwright. Never send navigation, trending topics, recommendations
// or arbitrary page HTML to the model. A date link anchors the post, not a quoted URL.
export function timelinePosts(): XPost[] {
  if (location.origin !== 'https://x.com' || !/^\/home\/?$/.test(location.pathname)) throw new Error('X home timeline required')
  const posts = new Map<string, XPost>()
  for (const article of document.querySelectorAll('article[data-testid="tweet"]')) {
    const time = article.querySelector('time')
    const link = time?.closest('a')
    if (!link || link.origin !== location.origin) continue
    const match = /^\/([\w]{1,15})\/status\/(\d{1,22})\/?$/.exec(link.pathname)
    if (!match) continue
    const text = Array.from(article.querySelectorAll<HTMLElement>('[data-testid="tweetText"]'), el => el.innerText.trim()).join('\n')
    const photos = Math.min(4, article.querySelectorAll('[data-testid="tweetPhoto"] img[src*="pbs.twimg.com/media/"]').length)
    if (!text && !photos) continue
    const id = match[2]!
    posts.set(id, { id, author: match[1]!, published: time?.dateTime, text: text.length > 3500 ? text.slice(0, 3500) + '…' : text, photos })
    if (posts.size >= 30) break
  }
  return Array.from(posts.values())
}

export async function readTimeline(page: Page, next: boolean): Promise<XPost[]> {
  checkTimeline(page.url())
  const article = page.locator('article[data-testid="tweet"]')
  await article.first().waitFor({ state: 'attached', timeout: 10000 }).catch(() => {
    throw new Error('No X posts loaded. Check connection and login in the browser.')
  })
  if (next) {
    const before = await page.evaluate(() => window.scrollY)
    await page.evaluate(() => window.scrollBy(0, Math.round(innerHeight * 0.8)))
    await page.waitForFunction(y => window.scrollY > y, before, { timeout: 1800 }).catch(() => undefined)
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  }
  const posts = await page.evaluate(timelinePosts)
  if (!posts.length) throw new Error('Timeline loaded but no post permalinks and content were readable. Check the X page.')
  return posts
}

export async function readPhoto(page: Page, id: string, index: number): Promise<Buffer> {
  checkTimeline(page.url())
  if (!/^\d{1,22}$/.test(id) || !Number.isInteger(index) || index < 1 || index > 4) throw new Error('Invalid post ID or photo number')
  const article = page.locator('article[data-testid="tweet"]').filter({ has: page.locator('a[href$="/status/' + id + '"] time') }).first()
  const photo = article.locator('[data-testid="tweetPhoto"] img[src*="pbs.twimg.com/media/"]').nth(index - 1)
  await photo.waitFor({ state: 'visible', timeout: 3500 })
  const matches = await article.evaluate((el, expected) => {
    const link = el.querySelector('time')?.closest('a')
    return link?.origin === 'https://x.com' && link.pathname.endsWith('/status/' + expected)
  }, id)
  if (!matches) throw new Error('This post has moved. Read the timeline again.')
  await photo.evaluate(img => (img as HTMLImageElement).decode())
  const jpeg = await photo.screenshot({ type: 'jpeg', quality: 86, scale: 'css', timeout: 5000 })
  checkTimeline(page.url())
  return jpeg
}
