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

// Self-contained for page.evaluate. Use the same post boundaries for reading and
// cropping. Only a same-origin status link around a timestamp identifies a post.
export function inspectTimeline(request?: PhotoRequest) {
  if (location.origin !== 'https://x.com' || !/^\/home\/?$/.test(location.pathname)) throw new Error('X home timeline required')
  const posts = new Map<string, XPost>()
  const containers = new Set<Element>()
  let photo: HTMLImageElement | null = null
  const roots = 'article, [role="article"], [data-testid="tweet"]'
  const links = document.querySelectorAll<HTMLTimeElement>('a[href*="/status/"] time')
  for (const time of links) {
    const link = time.closest('a')
    if (!link || link.origin !== location.origin) continue
    const match = /^\/([\w]{1,15})\/status\/(\d{1,22})\/?$/.exec(link.pathname)
    if (!match) continue
    const root = link.closest(roots) ?? link.closest('[data-testid="cellInnerDiv"]')
    if (!root || root.parentElement?.closest(roots) || containers.has(root)) continue
    // Quoted posts and article previews can contain their own dates, text and images.
    const own = (el: Element) => {
      const nested = el.parentElement?.closest(roots + ', [role="link"], [data-testid="card.wrapper"]')
      return !nested || nested === root || !root.contains(nested)
    }
    if (!own(link)) continue
    containers.add(root)
    const id = match[2]!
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
    posts.set(id, { id, author: match[1]!, published: time.dateTime, text: text.length > 3500 ? text.slice(0, 3500) + '…' : text, photos: images.length })
    if (posts.size >= 30) break
  }
  return {
    posts: Array.from(posts.values()), photo,
    articles: document.querySelectorAll(roots).length,
    timestamps: links.length,
    busy: !!document.querySelector('[role="progressbar"], [aria-busy="true"]'),
    login: !!document.querySelector('input[autocomplete="username"], [data-testid="loginButton"]'),
  }
}

// A mounted article may still be a skeleton. Wait for usable evidence, not one
// test id. Poll from the main process so hidden tabs need no animation frames.
async function waitForPosts(page: Page, previous?: Set<string>): Promise<XPost[]> {
  const deadline = Date.now() + (previous ? 3500 : 15000)
  for (;;) {
    checkTimeline(page.url())
    const state = await page.evaluate(inspectTimeline, undefined)
    checkTimeline(page.url())
    if (state.posts.some(p => !previous?.has(p.id))) return state.posts
    if (state.login && !state.posts.length) throw new Error('X is showing a sign-in prompt. Check the built-in browser.')
    if (Date.now() >= deadline) {
      if (state.posts.length) return state.posts
      const counts = `articles=${state.articles}, status timestamps=${state.timestamps}, loading indicator=${state.busy}`
      throw new Error(`Radar could not extract posts on X Home (${counts}). If posts are visible, report these counts. Login and connectivity are unconfirmed.`)
    }
    await delay(250)
  }
}

export async function readTimeline(page: Page, next: boolean): Promise<XPost[]> {
  const posts = await waitForPosts(page)
  if (!next) return posts
  await page.evaluate(() => {
    if (location.origin !== 'https://x.com' || !/^\/home\/?$/.test(location.pathname)) throw new Error('X home timeline required')
    window.scrollBy(0, Math.round(innerHeight * 0.8))
  })
  return waitForPosts(page, new Set(posts.map(p => p.id)))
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
