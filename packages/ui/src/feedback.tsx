import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from './cn'

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'

// Badges: a soft fill with the tone's text.
const tones: Record<Tone, string> = {
  neutral: 'bg-hover text-fg-muted',
  accent: 'bg-accent-soft text-accent',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
}

export function Badge({ tone = 'neutral', className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn('inline-flex h-5 items-center gap-1 rounded-full px-2 text-caption font-semibold whitespace-nowrap', tones[tone], className)}>
      {children}
    </span>
  )
}

export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return <LoaderCircle size={size} className={cn('animate-spin', className)} aria-hidden />
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md bg-surface px-1.5 font-sans text-caption text-fg-subtle">{children}</kbd>
}

/** A list that has not arrived yet: rows the height of the ones it will become,
 * so nothing jumps when it does (DESIGN.md 3.8). Static, not pulsing: a block
 * that keeps moving is one more thing to look at. */
export function ListSkeleton({ rows = 3, row = 'h-9 rounded-full', className }: { rows?: number; row?: string; className?: string }) {
  return (
    <div aria-hidden className={cn('flex flex-col gap-1.5', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={cn('bg-hover', row)} />
      ))}
    </div>
  )
}

/** In place of the missing content: a picture, what is empty, one line on what
 * belongs here, and at most one action. A page-sized one centres the group in
 * the room it replaces; a panel's is tighter, for a column beside a
 * conversation. Both keep the same room for the picture, so the 64px wolf and
 * a 20px icon sit at the same height and the title never moves. */
export function EmptyState({ icon, title, children, action, size = 'page' }: {
  icon?: ReactNode
  title: string
  children?: ReactNode
  action?: ReactNode
  size?: 'page' | 'panel'
}) {
  const page = size === 'page'
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 px-6 text-center', page ? 'py-12' : 'py-8')}>
      {icon && <div className={cn('flex items-center justify-center text-fg-subtle', page ? 'h-16' : 'h-10')}>{icon}</div>}
      <div className="text-ui font-medium text-fg">{title}</div>
      {children && <div className={cn('text-small text-fg-subtle', page && 'max-w-sm')}>{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

const callouts: Record<Tone, { Icon: LucideIcon; color: string }> = {
  neutral: { Icon: Info, color: 'text-fg-muted' },
  accent: { Icon: Info, color: 'text-accent' },
  success: { Icon: CircleCheck, color: 'text-success' },
  warning: { Icon: TriangleAlert, color: 'text-warning' },
  danger: { Icon: CircleAlert, color: 'text-danger' },
}

/** A message block in place: errors, warnings, notes. The tone shows as the
 * icon alone; the block itself stays neutral. */
export function Callout({ tone = 'neutral', className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  const { Icon, color } = callouts[tone]
  return (
    <div className={cn('flex items-start gap-2.5 rounded-2xl bg-surface px-4 py-3 text-ui text-fg', className)}>
      <Icon size={14} className={cn('mt-0.75 shrink-0', color)} aria-hidden />
      <div className="min-w-0 flex-1 break-words">{children}</div>
    </div>
  )
}
