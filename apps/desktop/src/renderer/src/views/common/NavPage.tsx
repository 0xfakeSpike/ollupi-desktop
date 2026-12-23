import type { HTMLAttributes, ReactNode } from 'react'
import { Page } from './Page'

/** Keep the categories beside the active panel on wide screens and above
 * it on narrow ones. Long workspace lists can scroll independently. */
export function NavPage({
  title,
  description,
  actions,
  nav,
  panel,
  children,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
  nav: ReactNode
  panel: HTMLAttributes<HTMLDivElement>
  children: ReactNode
}) {
  return (
    <Page title={title} description={description} actions={actions} section={panel.id}>
      <div className="flex min-w-0 flex-col gap-4 @3xl/page:flex-row @3xl/page:items-start @3xl/page:gap-7">
        <nav aria-label={title} className="shrink-0 overflow-auto p-1 @3xl/page:sticky @3xl/page:top-3 @3xl/page:-m-1 @3xl/page:max-h-[calc(100vh-13rem)] @3xl/page:w-40">
          {nav}
        </nav>
        <div {...panel} className="flex min-w-0 flex-1 flex-col gap-5">
          {children}
        </div>
      </div>
    </Page>
  )
}
