import { X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { IconButton } from './buttons'
import { cn } from './cn'

export interface DialogProps {
  title: string
  /** One sentence under the title on what the dialog is for. */
  description?: ReactNode
  onClose(): void
  children: ReactNode
  footer?: ReactNode
  /** 640px for long forms; 480px otherwise. */
  wide?: boolean
  /** The close button's accessible label, in the app's language. The button
   * shows only without a footer: a footer carries its own Cancel. */
  closeLabel: string
}

// How many dialogs are open. A dialog lies over the whole window, and
// the browser's page, drawn by the system above the interface, steps aside
// while one is open (useDialogOpen).
let openDialogs = 0
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const opened = (by: number) => {
  openDialogs += by
  for (const l of listeners) l()
}

/** Whether a dialog is open anywhere in the window. */
export function useDialogOpen(): boolean {
  return useSyncExternalStore(subscribe, () => openDialogs > 0)
}

/** What Tab may land on inside a dialog. */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** A modal; render it only while open. Escape and the backdrop close it. It
 * is a region of its own (region.ts): its menus and tooltips stay in it. */
export function Dialog({ title, description, onClose, children, footer, wide, closeLabel }: DialogProps) {
  const body = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const described = useId()
  const scrolls = useScrolls(body, content)
  useLayoutEffect(() => {
    opened(1)
    return () => opened(-1)
  }, [])
  // Focus enters the dialog and comes back where it was: a form puts the
  // caret in its first field, anything else starts at the dialog itself so
  // the first Tab reaches what is inside and not the page behind.
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : undefined
    const el = panel.current
    if (el) (el.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled]), select:not([disabled])') ?? el).focus()
    return () => {
      if (before?.isConnected) before.focus()
    }
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  // Tab goes round inside: the page behind a modal is not reachable from it.
  const trap = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return
    const el = panel.current
    if (!el) return
    const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.offsetParent !== null)
    const first = items[0]
    const last = items[items.length - 1]
    if (!first || !last) {
      e.preventDefault()
      return
    }
    const active = document.activeElement
    const inside = active instanceof Node && el.contains(active) && active !== el
    if (e.shiftKey && (!inside || active === first)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (!inside || active === last)) {
      e.preventDefault()
      first.focus()
    }
  }
  // Drawn at the root, as the menus are: a dialog opened from inside a
  // masked or clipped container (the sidebar's list fades its edges with a
  // mask) would otherwise be masked and clipped with it.
  return createPortal(
    // no-drag: the window's drag regions (the page headers) lie under the
    // dialog and would otherwise take its clicks there.
    <div className="fixed inset-0 z-50 flex animate-fade items-center justify-center bg-scrim p-6 [-webkit-app-region:no-drag]" onMouseDown={onClose}>
      <div
        ref={panel}
        role="dialog"
        data-region
        aria-modal
        aria-label={title}
        aria-describedby={description ? described : undefined}
        tabIndex={-1}
        onKeyDown={trap}
        className={cn(
          'flex max-h-full w-full animate-dialog flex-col rounded-4xl bg-raised shadow-lg outline-none dark:ring-1 dark:ring-line motion-reduce:animate-fade',
          wide ? 'max-w-dialog-wide' : 'max-w-dialog',
        )}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-6 pt-6">
          <div className="min-w-0 flex-1">
            <h2 className="text-title text-fg">{title}</h2>
            {description && <p id={described} className="mt-1 text-ui text-fg-muted">{description}</p>}
          </div>
          {!footer && (
            <IconButton label={closeLabel} size="sm" className="-mt-0.5 -mr-1" onClick={onClose}>
              <X size={14} />
            </IconButton>
          )}
        </div>
        <div ref={body} className="overflow-y-auto px-6 py-4 [scrollbar-gutter:stable]">
          <div ref={content}>{children}</div>
        </div>
        {footer && <div className={cn('flex justify-end gap-2.5 px-6 pb-6', scrolls && 'border-t border-line pt-4')}>{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/** Whether the viewport scrolls its content, kept current as either resizes. */
function useScrolls(viewport: RefObject<HTMLElement | null>, content: RefObject<HTMLElement | null>) {
  const [scrolls, setScrolls] = useState(false)
  useLayoutEffect(() => {
    const el = viewport.current
    if (!el || !content.current) return
    const check = () => setScrolls(el.scrollHeight > el.clientHeight)
    const observer = new ResizeObserver(check)
    observer.observe(el)
    observer.observe(content.current)
    return () => observer.disconnect()
  }, [viewport, content])
  return scrolls
}
