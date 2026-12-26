// Frameless, transparent screen-breaking Dusk Wolf overlay anchored to the
// bottom edge of the primary display. Plays the 3D wolf wake-up story:
// sleeping -> arching stretch -> rising & turning -> iconic Dusk moon emblem.

import { WakeUpWolf } from '../common/wolf/WakeUpWolf'

export function BreakoutOverlay() {
  return (
    <div className="pointer-events-none fixed inset-0 flex items-end justify-center overflow-hidden bg-transparent select-none">
      <div className="wake-overlay-shell relative flex w-full max-w-[540px] items-end justify-center pb-4">
        <WakeUpWolf mode="breakout" className="w-[460px] max-w-[94vw]" />
      </div>
    </div>
  )
}
