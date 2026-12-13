import { setTimeout as delay } from 'node:timers/promises'
import type { Page } from 'playwright-core'

export interface XPost {
  id: string
  author: string
  text: string
  published?: string
  photos: number
}

export function isTimeline(address: string): boolean {
  const url = URL.parse(address)
  return url?.origin === 'https://x.com' && /^\/home\/?$/.test(url.pathname)
}

export function checkTimeline(address: string): void {
  if (!isTimeline(address)) {
    throw new Error('Open the X home timeline. If prompted, sign in or complete verification in the built-in browser.')
  }
}

interface PhotoRequest {
  id: string
  index: number
}

// Self-contained for page.evaluate. Reading and cropping must agree on the
// outer post even if a quote has a timestamp and the outer post does not.
export function inspectTimeline(request?: PhotoRequest) {
  if (location.origin !== 'https://x.com' || !/^\/home\/?$/.test(location.pathname)) throw new Error('X home timeline required')
  const posts = new Map<string, XPost>()
  let photo: HTMLImageElement | null = null
  const roots = 'article, [role="article"], [data-testid="tweet"]'
  const articles = document.querySelectorAll(roots)
  const links = document.querySelectorAll<HTMLAnchorElement>('a[href*="/status/"]')
  const rows = new Map<Element, HTMLAnchorElement[]>()
  let timestamps = 0
  for (const link of Array.from(links)) {
    if (link.origin !== location.origin) continue
    if (link.querySelector('time')) timestamps++
    const root = link.closest(roots) ?? link.closest('[data-testid="cellInnerDiv"]')
    if (!root || root.parentElement?.closest(roots)) continue
    const row = rows.get(root) ?? []
    row.push(link)
    rows.set(root, row)
  }
  for (const [root, row] of rows) {
    const own = (el: Element) => {
      const nested = el.parentElement?.closest(roots + ', [role="link"], [data-testid="card.wrapper"]')
      return !nested || nested === root || !root.contains(nested)
    }
    if (root.closest('[data-testid="placementTracking"]') || root.querySelector('[data-testid="promotedIndicator"]')) continue
    const profile = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]'))
      .find(a => own(a) && !a.closest('[data-testid="tweetText"], div[lang]') && a.origin === location.origin && /^\/\w{1,15}\/?$/.test(a.pathname)
        && a.innerText.trim().toLowerCase() === '@' + a.pathname.split('/')[1]!.toLowerCase())
    const handle = profile?.pathname.split('/')[1]
    const candidates = new Map<string, { author: string, published?: string }>()
    for (const link of row) {
      if (!own(link) || link.closest('[data-testid="tweetText"], div[lang]')) continue
      const match = /^\/(\w{1,15}|i\/web)\/status\/(\d{1,22})(\/(?:analytics|photo\/[1-4]|video\/1))?\/?$/.exec(link.pathname)
      if (!match) continue
      const author = match[1] === 'i' || match[1] === 'i/web' ? handle : match[1]
      if (!author || (handle && author.toLowerCase() !== handle.toLowerCase())) continue
      // A media or analytics link alone needs a matching profile.
      if (match[3] && !handle) continue
      const id = match[2]!
      const published = link.querySelector('time')?.dateTime || undefined
      if (!candidates.has(id) || published) candidates.set(id, { author, published })
    }
    if (candidates.size !== 1) continue
    // Sponsored rows can have a views link but no original post permalink.
    if (row.every(a => a.pathname.endsWith('/analytics'))) {
      const promoted = Array.from(root.querySelectorAll('span')).some(el =>
        own(el) && !el.closest('[data-testid="tweetText"], div[lang]') && /^(Ad|Promoted|广告|廣告)$/.test(el.innerText.trim()))
      if (promoted) continue
    }
    const [id, { author, published }] = Array.from(candidates)[0]!
    if (posts.has(id) || (request && request.id !== id)) continue
    const parts = (selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector))
      .filter(own).map(el => el.innerText.trim()).filter(Boolean)
    const marked = parts('[data-testid="tweetText"]')
    const text = (marked.length ? marked : parts('div[lang]:not([data-testid="User-Name"] *)')).join('\n')
    const images = Array.from(root.querySelectorAll<HTMLImageElement>('img[src^="https://pbs.twimg.com/media/"]'))
      .filter(own).slice(0, 4)
    if (!text && !images.length) continue
    if (request) {
      photo = images[request.index - 1] ?? null
      break
    }
    posts.set(id, { id, author, published, text: text.length > 3500 ? text.slice(0, 3500) + '…' : text, photos: images.length })
    if (posts.size >= 30) break
  }
  return {
    posts: Array.from(posts.values()), photo,
    articles: articles.length, timestamps, links: links.length,
    bodies: document.querySelectorAll('[data-testid="tweetText"], article div[lang]').length,
    busy: !!document.querySelector('[role="progressbar"], [aria-busy="true"]'),
    login: !!document.querySelector('input[autocomplete="username"], [data-testid="loginButton"]'),
  }
}

// Use the same accessibility snapshot as browser_snapshot, locally. Never
// send the page, unrelated links, or generated IDs to the Radar conversation.
export function postsFromSnapshot(snapshot: string): XPost[] {
  const posts = new Map<string, XPost>()
  let depth = -1
  let author = ''
  let id = ''
  let text: string[] = []
  const finish = () => {
    const body = text.join('\n').trim()
    if (id && author && body && !posts.has(id)) {
      posts.set(id, { id, author, text: body.length > 3500 ? body.slice(0, 3500) + '…' : body, photos: 0 })
    }
    depth = -1
    author = id = ''
    text = []
  }
  for (const line of snapshot.split('\n')) {
    const node = line.trimStart()
    if (!node.startsWith('- ')) continue
    const indent = line.length - node.length
    if (depth >= 0 && indent <= depth) finish()
    if (posts.size >= 30) break
    if (depth < 0) {
      if (/^- article(?: |:)/.test(node)) depth = indent
      continue
    }
    if (/^- (?:article|group|separator|generic "(?:Quote |引用)|link "(?:Quote |引用))/.test(node)) {
      finish()
      continue
    }
    if (!id) {
      const profile = /^- link "@(\w{1,15})"/.exec(node)
      if (profile && !author) author = profile[1]!
      if (/^- generic(?: \[[^\]]+\])*: (?:Ad|Promoted|广告|廣告)$/.test(node)) {
        finish()
        continue
      }
      const link = /^- \/url: (?:https:\/\/x\.com)?\/(\w{1,15}|i\/web)\/status\/(\d{1,22})\/?(?:[?#].*)?$/.exec(node)
      if (link && author && ['i', 'i/web', author.toLowerCase()].includes(link[1]!.toLowerCase())) id = link[2]!
      // Stop at the post menu rather than treating links in the body as evidence.
      if (/^- button "(?:More|更多)"/.test(node)) finish()
      continue
    }
    if (/^- (?:link |\/url:)/.test(node)) {
      finish()
      continue
    }
    const part = /^- (?:generic|text)(?: \[[^\]]+\])*: (.+)$/.exec(node)
    if (part) text.push(part[1]!)
  }
  if (depth >= 0) finish()
  return Array.from(posts.values())
}

async function inspectHome(page: Page) {
  checkTimeline(page.url())
  const state = await page.evaluate(inspectTimeline, undefined)
  checkTimeline(page.url())
  if (state.login && !state.posts.length) throw new Error('X is showing a sign-in prompt. Check the built-in browser.')
  return state
}

// A mounted article may still be a skeleton. Poll from the main process so
// hidden tabs need no animation frames. Limit snapshot work on changing pages.
export async function readTimeline(page: Page, next: boolean): Promise<XPost[]> {
  let previous: Set<string> | undefined
  if (next) {
    const current = await inspectHome(page)
    previous = new Set(current.posts.map(p => p.id))
    await page.evaluate(() => {
      if (location.origin !== 'https://x.com' || !/^\/home\/?$/.test(location.pathname)) throw new Error('X home timeline required')
      window.scrollBy(0, Math.round(innerHeight * 0.8))
    })
    await delay(250)
  }
  const deadline = Date.now() + (next ? 3500 : 15000)
  let triedSnapshot = false
  for (;;) {
    const state = await inspectHome(page)
    if (state.posts.some(p => !previous?.has(p.id))) return state.posts
    const expired = Date.now() >= deadline
    if (!state.posts.length && state.articles && (expired || (!triedSnapshot && !state.busy))) {
      triedSnapshot = true
      const snapshot = await page.ariaSnapshot({ mode: 'ai', timeout: 2000 })
      checkTimeline(page.url())
      const posts = postsFromSnapshot(snapshot)
      if (posts.length) return posts
    }
    if (expired) {
      if (state.posts.length) return state.posts
      const counts = `articles=${state.articles}, status timestamps=${state.timestamps}, status links=${state.links}, text nodes=${state.bodies}, loading indicator=${state.busy}`
      throw new Error(`Radar could not extract posts on X Home (${counts}). If posts are visible, report these counts. Login and connectivity are unconfirmed.`)
    }
    await delay(250)
  }
}

export async function readPhoto(page: Page, id: string, index: number): Promise<Buffer> {
  checkTimeline(page.url())
  if (!/^\d{1,22}$/.test(id) || !Number.isInteger(index) || index < 1 || index > 4) throw new Error('Invalid post ID or photo number')
  const state = await page.evaluateHandle(inspectTimeline, { id, index })
  const handle = await state.getProperty('photo')
  try {
    const photo = handle.asElement()
    if (!photo) throw new Error('This post or photo has moved. Read the timeline again.')
    await photo.waitForElementState('visible', { timeout: 3500 })
    const src = await photo.evaluate(async img => {
      await img.decode()
      return img.currentSrc
    })
    checkTimeline(page.url())
    const jpeg = await photo.screenshot({ type: 'jpeg', quality: 86, scale: 'css', timeout: 5000 })
    checkTimeline(page.url())
    const current = await page.evaluateHandle(inspectTimeline, { id, index })
    try {
      const same = await current.evaluate((now, expected) =>
        now.photo === expected.img && now.photo?.currentSrc === expected.src, { img: photo, src })
      if (!same) {
        throw new Error('This post or photo has moved. Read the timeline again.')
      }
    } finally { await current.dispose() }
    return jpeg
  } finally {
    await handle.dispose()
    await state.dispose()
  }
}
