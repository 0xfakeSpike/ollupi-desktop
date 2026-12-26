// Frameless, transparent screen-breaking Dusk Wolf overlay anchored to the
// bottom edge of the primary display. Powered by the pure-code 3D SDF engine
// (0 KB video, instant Retina-crisp playback): sleeping -> arching stretch ->
// rising & turning -> joyful front wave -> Dusk Wolf sticker icon.

import { ProceduralBreakout } from '../common/wolf/ProceduralBreakout'

export function BreakoutOverlay() {
  return (
    <div className="pointer-events-none fixed inset-0 flex items-end justify-center overflow-hidden bg-transparent select-none">
      <div className="wake-overlay-shell relative flex w-full max-w-[420px] items-end justify-center pb-4">
        <ProceduralBreakout size={320} />
      </div>
    </div>
  )
}
