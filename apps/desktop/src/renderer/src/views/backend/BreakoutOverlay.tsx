// Frameless, transparent screen-breaking Dusk Wolf overlay anchored to the
// bottom edge of the primary display. Uses the articulated skeletal wolf rig
// (real blinking, ear twitching, shoulder+wrist paw waving, cursor tracking).

import { InteractiveWolfRig } from '../common/InteractiveWolfRig'

export function BreakoutOverlay() {
  return (
    <div className="pointer-events-none fixed inset-0 flex items-end justify-center overflow-hidden bg-transparent select-none">
      <div className="breakout-stage relative flex w-full max-w-[480px] items-end justify-center">
        <div
          aria-hidden
          className="breakout-glow pointer-events-none absolute right-6 bottom-0 left-6 h-[70%] rounded-full"
        />
        <InteractiveWolfRig
          mode="breakout"
          className="breakout-wolf relative block h-auto w-[420px] max-w-[92vw] origin-bottom select-none"
        />
      </div>
    </div>
  )
}
