// Monochrome illustrations for empty states. The Dock keeps its own artwork.
import type { CSSProperties } from 'react'
import { EMBLEM, POSES } from './wolfArt'

export type WolfPose = keyof typeof POSES

export function Wolf({ pose, className, ground = 'var(--color-canvas)' }: { pose: WolfPose; className?: string; ground?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      fill="currentColor"
      overflow="visible"
      className={className}
      style={{ '--cut': ground } as CSSProperties}
      dangerouslySetInnerHTML={{ __html: POSES[pose] }}
    />
  )
}

/** The round emblem for the startup screen. */
export function Emblem({ className }: { className?: string }) {
  return <svg aria-hidden viewBox="0 0 100 100" className={className} data-emblem="" dangerouslySetInnerHTML={{ __html: EMBLEM }} />
}
