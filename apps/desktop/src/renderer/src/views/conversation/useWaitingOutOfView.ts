// Whether the cards asking the person something (an approval, a question)
// have all scrolled out of the conversation's view, and a way back to the
// first one: the pill above the message box says so (DESIGN.md 3.2). The
// cards mark themselves with data-pending-request.

import { useEffect, useState, type RefObject } from 'react'
import { useHasRequests, useThreadRequests } from '../../domains/requests'
import { typing } from '../requests/ApprovalCard'

/** How much of a tall card counts as seen when less than a quarter shows. */
const SEEN_PX = 120

export function useWaitingOutOfView(scroller: RefObject<HTMLElement | null>, threadId: string) {
  // A child agent can have a card here even when this thread has none.
  const hasRequests = useHasRequests()
  const count = useThreadRequests(threadId).length
  const [location, setLocation] = useState<'missing' | 'visible' | 'above' | 'below'>('missing')

  useEffect(() => {
    const root = scroller.current
    setLocation('missing')
    if (!root || !hasRequests) return
    const shown = new Map<Element, boolean>()
    const update = () => {
      const first = root.querySelector('[data-pending-request]')
      if (!first) setLocation('missing')
      else if ([...shown.values()].some(Boolean)) setLocation('visible')
      else setLocation(first.getBoundingClientRect().top < root.getBoundingClientRect().top ? 'above' : 'below')
    }
    const io = new IntersectionObserver(
      (entries) => {
        // An edge peeking in is not a card one can read and answer.
        for (const e of entries) {
          if (shown.has(e.target)) shown.set(e.target, e.isIntersecting && (e.intersectionRatio >= 0.25 || e.intersectionRect.height >= SEEN_PX))
        }
        update()
      },
      { root, threshold: [0, 0.1, 0.25, 0.5, 1] },
    )
    // A card can render after the request arrives (a process opening).
    const watch = () => {
      for (const el of shown.keys()) {
        if (root.contains(el)) continue
        io.unobserve(el)
        shown.delete(el)
      }
      for (const el of root.querySelectorAll('[data-pending-request]')) {
        if (!shown.has(el)) {
          shown.set(el, true)
          io.observe(el)
        }
      }
      update()
    }
    watch()
    const mo = new MutationObserver(watch)
    mo.observe(root, { childList: true, subtree: true })
    return () => {
      io.disconnect()
      mo.disconnect()
    }
  }, [scroller, threadId, hasRequests])

  const reveal = () => {
    const card = scroller.current?.querySelector<HTMLElement>('[data-pending-request]')
    if (!card) return
    card.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    // The card's own first answer (an approval marks it), not a copy button in its body.
    const answer = card.querySelector<HTMLElement>('[data-default]') ?? card.querySelector<HTMLElement>('[role="radio"], [role="checkbox"], input')
    if (!typing()) answer?.focus({ preventScroll: true })
  }
  return {
    count,
    mounted: location !== 'missing',
    hidden: location === 'above' || location === 'below',
    above: location === 'above',
    reveal,
  }
}
