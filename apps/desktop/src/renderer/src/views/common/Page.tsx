import type { ReactNode } from 'react'
import { BackToChat } from './BackToChat'

interface Heading {
  title: ReactNode
  actions?: ReactNode
}

export function PageHeader({ title, actions }: Heading) {
  return (
    <header className="drag flex h-18 shrink-0 items-center border-b border-line">
      <div className="mx-auto flex w-full max-w-[960px] items-center gap-3 px-6">
        <BackToChat />
        <h1 className="min-w-0 flex-1 truncate text-display">{title}</h1>
        {actions}
      </div>
    </header>
  )
}

export function Page({ title, description, actions, children }: Heading & { description?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <PageHeader title={title} actions={actions} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[960px] flex-col gap-4 px-6 pt-5 pb-16">
          {description && <p className="text-ui text-fg-muted">{description}</p>}
          {children}
        </div>
      </div>
    </div>
  )
}
