// The little wolf, for the app's quiet moments: empty states, theme preview,
// and first use. Powered by the pure-code 3D SDF WolfCanvas engine (zero old
// silhouette SVGs); under the dusk theme a little colorful grass and fireflies
// still sit at its feet. The emblem uses the canonical assets/brand/ SVGs.

import { cn } from '@ollupi/ui'
import appIconDuskSvg from '../../../../../../../../assets/brand/app-icon-dusk.svg'
import appIconLightSvg from '../../../../../../../../assets/brand/app-icon.svg'
import { useAppearance } from '../../../domains/appearance'
import { WolfCanvas } from './WolfCanvas'
import { HORIZON, POSE_GRASS } from './wolfArt'
import type { WolfState } from './wolfEngine'

export type WolfPose = 'sit' | 'listen' | 'sniff' | 'trot' | 'rest' | 'sleep'
export type WolfMood = 'idle' | 'peek' | 'thinking' | 'waiting' | 'still'

const stateForPose: Record<WolfPose, WolfState> = {
  sit: 'sit',
  listen: 'alert',
  sniff: 'wake',
  trot: 'trot',
  rest: 'sleep',
  sleep: 'sleep',
}

const useDusk = () => useAppearance((s) => s.theme === 'dusk')

export function Wolf({
  pose,
  mood = 'idle',
  className,
}: {
  pose: WolfPose
  mood?: WolfMood
  className?: string
  ground?: string
}) {
  const dusk = useDusk()
  const still = mood === 'still'
  return (
    <span
      aria-hidden
      className={cn(
        'relative inline-flex items-end justify-center overflow-visible',
        dusk && !still && 'wolf-live',
        className,
      )}
    >
      <WolfCanvas
        pose={stateForPose[pose]}
        size={still ? 56 : 76}
        trackCursor={!still}
        interactive={!still}
        className="size-full max-h-full max-w-full object-contain"
      />
      {dusk && !still && (
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          overflow="visible"
          className="pointer-events-none absolute inset-0 size-full"
          dangerouslySetInnerHTML={{ __html: POSE_GRASS }}
        />
      )}
    </span>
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
