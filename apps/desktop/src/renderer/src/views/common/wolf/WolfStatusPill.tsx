// Minimalist translucent status capsule mounted right beside the live 3D wolf.
// Replaces the separate bottom "Working on it" row so status and mascot act
// as one cohesive living indicator.

import { cn } from '@ollupi/ui'

export type WolfStatusTone = 'normal' | 'waiting'

export function WolfStatusPill({
  label,
  tone = 'normal',
  onClick,
  className,
}: {
  label: string
  tone?: WolfStatusTone
  onClick?: () => void
  className?: string
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      role={onClick ? undefined : 'status'}
      onClick={onClick}
      className={cn(
        'pointer-events-auto inline-flex max-w-[220px] items-center gap-1.5 rounded-full border border-line/80 bg-surface/92 px-2.5 py-1 text-[12px] leading-none font-medium whitespace-nowrap text-fg-muted shadow-sm backdrop-blur-md transition-all duration-150',
        onClick && 'cursor-pointer hover:border-line-strong hover:text-fg',
        tone === 'waiting' && 'border-accent/40 text-fg',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'size-1.5 shrink-0 rounded-full',
          tone === 'waiting' ? 'bg-accent' : 'breathe bg-ink',
        )}
      />
      <span className="truncate">{label}</span>
    </Tag>
  )
}
