// Cinematic transparent VP9 WebM intro animation (Kling 3D render, watermark
// removed, floodfill-keyed alpha, 2.4x speed, 1.5x upscaled & sharpened).
// Plays the wolf sleeping -> arching back stretch -> rising & turning ->
// iconic sitting profile, then in 'breakout' mode morphs cleanly into the
// Dusk moon emblem.

import { useEffect, useRef, useState } from 'react'
import appIconDuskSvg from '../../../../../../../../assets/brand/app-icon-dusk.svg'
import wakeIntroWebm from '../../../../../../../../assets/brand/wolf/wake_intro.webm'

export function WakeUpWolf({
  mode,
  className,
}: {
  /** 'breakout': plays full screen-edge video -> iconic Dusk emblem -> soft exit.
   *  'card': plays video -> rests on the iconic final frame (click to replay). */
  mode: 'breakout' | 'card'
  className?: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [showEmblem, setShowEmblem] = useState(false)

  useEffect(() => {
    setShowEmblem(false)
    const v = videoRef.current
    if (!v) return
    v.currentTime = 0
    void v.play().catch(() => {})
  }, [mode])

  const replay = () => {
    const v = videoRef.current
    if (!v) return
    setShowEmblem(false)
    v.currentTime = 0
    void v.play().catch(() => {})
  }

  return (
    <div
      role="presentation"
      onClick={mode === 'card' ? replay : undefined}
      title={mode === 'card' ? 'Click to replay' : undefined}
      className={[
        'relative flex aspect-[840/720] items-end justify-center select-none',
        mode === 'card' ? 'cursor-pointer' : 'pointer-events-none',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Subtle twilight glow behind the wolf */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-[12%] bottom-[8%] h-[68%] rounded-full blur-2xl transition-opacity duration-700"
        style={{
          background: showEmblem
            ? 'radial-gradient(circle, rgb(231 195 178 / 0.44) 0%, rgb(141 128 179 / 0.34) 48%, transparent 74%)'
            : 'radial-gradient(circle, rgb(141 128 179 / 0.3) 0%, rgb(61 55 104 / 0.14) 52%, transparent 74%)',
        }}
      />

      <video
        ref={videoRef}
        src={wakeIntroWebm}
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={() => {
          if (mode === 'breakout') setShowEmblem(true)
        }}
        className={[
          'pointer-events-none relative size-full object-contain object-bottom drop-shadow-[0_18px_28px_rgba(6,5,14,0.58)] transition-all duration-700 ease-out select-none',
          showEmblem ? 'scale-90 opacity-0' : 'opacity-100',
        ].join(' ')}
      />

      {mode === 'breakout' && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center transition-all duration-700 ease-[cubic-bezier(0.22,1.18,0.36,1)]"
          style={{
            opacity: showEmblem ? 1 : 0,
            transform: showEmblem ? 'scale(1) translateY(0)' : 'scale(0.76) translateY(18px)',
          }}
        >
          <img
            aria-hidden
            alt=""
            src={appIconDuskSvg}
            draggable={false}
            className="size-[42%] drop-shadow-[0_20px_44px_rgba(20,16,38,0.72)] select-none"
          />
        </div>
      )}
    </div>
  )
}
