// The little wolf, for the app's quiet moments only (DESIGN.md 0.4): empty
// states and first use, never in the flow, the approval card, the status
// line or anything repeated. A pose is one colour, the colour of the text
// around it, cut out in the ground it sits on; under the dusk theme a little
// grass and a firefly sit at its feet. The emblem is the brand's own, oat or,
// under dusk, the wolf in a dusk sky. The savanna's other accents, the horizon
// and the dragonfly, belong to the dusk theme alone. Decorative: hidden from
// screen readers, they say nothing the words beside them do not.

import { cn } from '@ollupi/ui'
import type { CSSProperties } from 'react'
import appIconDuskSvg from '../../../../../../../../assets/brand/app-icon-dusk.svg'
import appIconLightSvg from '../../../../../../../../assets/brand/app-icon.svg'
import { useAppearance } from '../../../domains/appearance'
import { HORIZON, POSE_GRASS, POSES } from './wolfArt'

export type WolfPose = keyof typeof POSES
export type WolfMood = 'idle' | 'peek' | 'thinking' | 'waiting' | 'still'

const moodClass: Record<WolfMood, string> = {
  idle: 'wolf-breathe',
  peek: 'wolf-peek',
  thinking: 'wolf-thinking',
  waiting: 'wolf-waiting',
  still: '',
}

const useDusk = () => useAppearance((s) => s.theme === 'dusk')

export function Wolf({
  pose,
  mood = 'idle',
  className,
  ground = 'var(--color-canvas)',
}: {
  pose: WolfPose
  mood?: WolfMood
  className?: string
  ground?: string
}) {
  const dusk = useDusk()
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      fill="currentColor"
      overflow="visible"
      className={cn(moodClass[mood], dusk && mood !== 'still' && 'wolf-live', className)}
      style={{ '--cut': ground } as CSSProperties}
      dangerouslySetInnerHTML={{ __html: POSES[pose] + (dusk ? POSE_GRASS : '') }}
    />
  )
}

/** The brand icon emblem in its theme's colours (from assets/brand/). */
export function Emblem({ className, animate = false }: { className?: string; animate?: boolean }) {
  const dusk = useDusk()
  return (
    <img
      aria-hidden
      alt=""
      src={dusk ? appIconDuskSvg : appIconLightSvg}
      draggable={false}
      className={cn('select-none', animate && 'wolf-peek', className)}
      data-emblem=""
    />
  )
}

/** A small savanna horizon for an empty page, under dusk only. */
export function Horizon({ className, force = false }: { className?: string; force?: boolean }) {
  const dusk = useDusk()
  if (!dusk && !force) return null
  return (
    <svg
      aria-hidden
      viewBox="0 0 420 120"
      className={cn('wolf-live', className)}
      dangerouslySetInnerHTML={{ __html: HORIZON }}
    />
  )
}
