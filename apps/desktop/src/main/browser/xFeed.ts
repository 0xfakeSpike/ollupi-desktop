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
    // X may mount the link well before the image, and the image can be
    // inside a role=link. Keep its actual index even with missing thumbnails.
    const slots = new Map<number, HTMLImageElement | null>()
    for (const a of row) {
      const match = /^\/(\w{1,15}|i\/web)\/status\/(\d+)\/photo\/([1-4])\/?$/.exec(a.pathname)
      if (!match || match[2] !== id || !['i', 'i/web', author.toLowerCase()].includes(match[1]!.toLowerCase())) continue
      if (a.closest('[data-testid="tweetText"], [data-testid="card.wrapper"]')) continue
      const img = a.querySelector<HTMLImageElement>('img[src^="https://pbs.twimg.com/media/"]')
      const slot = Number(match[3])
      if (img || !slots.has(slot)) slots.set(slot, img)
    }
    if (!slots.size) {
      for (const img of Array.from(root.querySelectorAll<HTMLImageElement>('img[src^="https://pbs.twimg.com/media/"]')).filter(own)) {
        if (img.closest('a[href*="/status/"]')) continue
        slots.set(slots.size + 1, img)
        if (slots.size === 4) break
      }
    }
    if (!text && !slots.size) continue
    if (request) {
      photo = slots.get(request.index) ?? null
      break
    }
    posts.set(id, { id, author, published, text: text.length > 3500 ? text.slice(0, 3500) + '…' : text, photos: Math.max(0, ...slots.keys()) })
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
  let photos = 0
  let readingText = true
  let text: string[] = []
  const finish = () => {
    const body = text.join('\n').trim()
    if (id && author && (body || photos) && !posts.has(id)) {
      posts.set(id, { id, author, text: body.length > 3500 ? body.slice(0, 3500) + '…' : body, photos })
    }
    depth = -1
    author = id = ''
    text = []
    photos = 0
    readingText = true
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
    // Photo links often follow the text under unnamed link nodes.
    // A quote or a link to another post never supplies this post's photos.
    if (/^- (?:link\b|\/url:)/.test(node)) readingText = false
    const image = /^- \/url: (?:https:\/\/x\.com)?\/(\w{1,15}|i\/web)\/status\/(\d+)\/photo\/([1-4])\/?(?:[?#].*)?$/.exec(node)
    if (image && image[2] === id && ['i','i/web',author.toLowerCase()].includes(image[1]!.toLowerCase())) {
      photos = Math.max(photos, Number(image[3]))
    }
    if (!readingText) continue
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

type LoadMedia = (src: string) => Promise<Buffer>

export async function readPhoto(page: Page, id: string, index: number, loadMedia: LoadMedia): Promise<Buffer> {
  checkTimeline(page.url())
  if (!/^\d{1,22}$/.test(id) || !Number.isInteger(index) || index < 1 || index > 4) throw new Error('Invalid post ID or photo number')
  const state = await page.evaluateHandle(inspectTimeline, { id, index })
  const handle = await state.getProperty('photo')
  try {
    const photo = handle.asElement()
    if (!photo) throw new Error('No matching photo thumbnail on Home.')
    await photo.waitForElementState('visible', { timeout: 3500 })
    const src = await photo.evaluate(async img => {
      await Promise.race([img.decode(), new Promise((_, reject) => setTimeout(() => reject(new Error('Photo decode timed out')), 3500))])
      return img.currentSrc
    })
    checkTimeline(page.url())
    const jpeg = await loadMedia(src).catch(() =>
      photo.screenshot({ type: 'jpeg', quality: 86, scale: 'css', timeout: 5000 }))
    checkTimeline(page.url())
    const current = await page.evaluateHandle(inspectTimeline, { id, index })
    try {
      const same = await current.evaluate((now, expected) =>
        now.photo === expected.img && now.photo?.currentSrc === expected.src, { img: photo, src })
      if (!same) {
        throw new Error('Photo changed during capture. Read the timeline again.')
      }
    } finally { await current.dispose() }
    return jpeg
  } finally {
    await handle.dispose()
    await state.dispose()
  }
}

// Direct photo URLs are loaded in a temporary X tab. Verify the selected
// post and index on both sides of capture. Never capture the whole timeline.
export async function readPhotoDetail(page: Page, id: string, index: number, loadMedia: LoadMedia): Promise<Buffer> {
  const matches = () => {
    const url = URL.parse(page.url())
    const match = /^\/(?:\w{1,15}|i\/web)\/status\/(\d+)\/photo\/([1-4])\/?$/.exec(url?.pathname ?? '')
    return url?.origin === 'https://x.com' && match?.[1] === id && Number(match[2]) === index
  }
  const deadline = Date.now() + 8000
  do {
    if (!matches()) throw new Error('X did not open the requested photo. Verify the post and sign-in status.')
    const handle = await page.evaluateHandle(() => {
      const candidates = Array.from(document.querySelectorAll<HTMLImageElement>(
        '[role="dialog"] img[src^="https://pbs.twimg.com/media/"], [data-testid="swipe-to-dismiss"] img[src^="https://pbs.twimg.com/media/"]'))
      const visible = candidates.filter(img => {
        const box = img.getBoundingClientRect()
        const x = box.left + box.width / 2
        const y = box.top + box.height / 2
        return !img.closest('article,[role="article"],[aria-hidden="true"]') && img.complete && img.naturalWidth > 0 &&
          box.width > 0 && box.height > 0 && x > 0 && x < innerWidth && y > 0 && y < innerHeight
      })
      return visible.length === 1 ? visible[0]! : null
    })
    try {
      const image = handle.asElement()
      if (image) {
        const src = await image.evaluate(img => img.currentSrc)
        const data = await loadMedia(src)
        if (!matches() || await image.evaluate(img => img.currentSrc) !== src) throw new Error('Photo changed during capture.')
        return data
      }
    } finally { await handle.dispose() }
    await delay(250)
  } while (Date.now() < deadline)
  throw new Error('No verified image in the X photo viewer. Mark this image unverified and assess the post text independently.')
}
