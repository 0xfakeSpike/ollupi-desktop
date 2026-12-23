import { Button } from '@ollupi/ui'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { returnToConversation } from '../../domains/conversation'
import { useT } from '../../i18n'

interface PageProps {
  title: string
  description?: ReactNode
  actions?: ReactNode
  /** Changing sections should reveal the start of the new panel. */
  section?: string
  children: ReactNode
}

/** The toolbar stays put while the page scrolls, keeping the way back to
 * the conversation in reach even in a long catalog. */
export function Page({ title, description, actions, section, children }: PageProps) {
  const m = useT()
  const scroller = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
  }, [section])

  return (
    <div className="@container/page flex h-full min-w-0 flex-col">
      <header className="drag flex h-13.5 shrink-0 items-center gap-2 border-b border-line px-4 text-ui">
        <Button variant="ghost" icon={<ArrowLeft size={16} />} className="px-2 font-medium" onClick={returnToConversation}>
          {m.common.backToConversation}
        </Button>
        <span className="text-fg-subtle">Ollupi</span>
        <ChevronRight size={12} aria-hidden className="shrink-0 text-fg-subtle" />
        <span className="truncate font-semibold text-fg">{title}</span>
      </header>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-[clamp(18px,4cqw,48px)] pt-8 pb-16">
          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5">
            <div className="min-w-0 flex-[1_1_16rem]">
              <h1 className="text-display text-fg">{title}</h1>
              {description && <p className="mt-1 text-ui break-words text-fg-muted">{description}</p>}
            </div>
            {actions}
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}
