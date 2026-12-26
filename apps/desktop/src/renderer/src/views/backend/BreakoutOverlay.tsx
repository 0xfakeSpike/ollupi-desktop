// Frameless, transparent screen-breaking Dusk Wolf overlay anchored to the
// bottom edge of the primary display. Plays once on cold launch and can be
// replayed from Settings -> General -> Welcome guide.

import wolfPeek from '../../assets/dusk-wolf-peek.png'

export function BreakoutOverlay() {
  return (
    <div className="pointer-events-none fixed inset-0 flex items-end justify-center overflow-hidden bg-transparent select-none">
      <div className="breakout-stage relative flex w-full max-w-[460px] items-end justify-center">
        <div
          aria-hidden
          className="breakout-glow pointer-events-none absolute right-6 bottom-0 left-6 h-[70%] rounded-full"
        />
        <img
          src={wolfPeek}
          alt=""
          draggable={false}
          className="breakout-wolf relative block h-auto w-[410px] max-w-[92vw] origin-bottom select-none"
        />
      </div>
    </div>
  )
}
