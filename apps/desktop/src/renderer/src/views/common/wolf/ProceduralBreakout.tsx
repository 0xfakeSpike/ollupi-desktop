// Pure-code procedural 3D SDF screen-breaking entrance animation.
// Zero video/sprite assets: drives `wolfEngine.ts` directly through:
//   0.00-0.90s  sleep   (rises over the bottom rim with floating z z)
//   0.90-1.90s  stretch (arches back lazily, starts turning toward viewer)
//   1.90-2.70s  wake    (rises up, turns cleanly to face front)
//   2.70-3.60s  happy   (playful hop + tail wag, symmetric front eyes)
//   3.60-4.40s  emblem  (smooth morph into the Dusk Wolf sticker icon)

import { useEffect, useRef, useState } from 'react'
import appIconDuskSvg from '../../../../../../../../assets/brand/app-icon-dusk.svg'
import { renderWolf, WolfAnimator, type WolfState } from './wolfEngine'

const TOTAL_SEC = 4.4

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return 1 - (1 - c) ** 3
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t))
}

export function ProceduralBreakout({
  size = 240,
  onComplete,
  className,
}: {
  size?: number
  onComplete?: () => void
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const doneRef = useRef(onComplete)
  doneRef.current = onComplete
  const [showEmblem, setShowEmblem] = useState(false)
  const [phaseLabel, setPhaseLabel] = useState<'sleep' | 'stretch' | 'wake' | 'happy' | 'emblem'>('sleep')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const anim = new WolfAnimator('sleep')
    const start = performance.now()
    let last = start
    let raf = 0
    let finished = false
    let emblemShown = false
    let lastPhase: 'sleep' | 'stretch' | 'wake' | 'happy' | 'emblem' = 'sleep'

    const frame = (now: number) => {
      const elapsed = (now - start) / 1000
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now

      let state: WolfState
      let bodyYaw: number
      let rise = 1
      let scalePop = 1

      if (elapsed < 0.9) {
        state = 'sleep'
        bodyYaw = 0.05
        rise = easeOutCubic(elapsed / 0.72)
        if (lastPhase !== 'sleep') {
          lastPhase = 'sleep'
          setPhaseLabel('sleep')
        }
      } else if (elapsed < 1.9) {
        state = 'stretch'
        const p = (elapsed - 0.9) / 1.0
        bodyYaw = lerp(0.05, 0.55, easeOutCubic(p))
        if (lastPhase !== 'stretch') {
          lastPhase = 'stretch'
          setPhaseLabel('stretch')
        }
      } else if (elapsed < 2.7) {
        state = 'wake'
        const p = (elapsed - 1.9) / 0.8
        bodyYaw = lerp(0.55, Math.PI / 2 - 0.24, easeOutCubic(p))
        scalePop = 1 + Math.sin(p * Math.PI) * 0.06
        if (lastPhase !== 'wake') {
          lastPhase = 'wake'
          setPhaseLabel('wake')
        }
      } else if (elapsed < 3.6) {
        state = 'happy'
        const p = (elapsed - 2.7) / 0.9
        bodyYaw = lerp(Math.PI / 2 - 0.24, Math.PI / 2, easeOutCubic(p))
        if (lastPhase !== 'happy') {
          lastPhase = 'happy'
          setPhaseLabel('happy')
        }
      } else {
        state = 'happy'
        bodyYaw = Math.PI / 2
        if (!emblemShown) {
          emblemShown = true
          setShowEmblem(true)
          lastPhase = 'emblem'
          setPhaseLabel('emblem')
        }
      }

      anim.setState(state)
      const pose = anim.step(dt, 0, 0)
      // Align eyes straight at viewer during wake/happy front moments
      const effectiveYaw = elapsed >= 2.7 ? Math.PI / 2 - pose.headYaw : bodyYaw

      ctx.save()
      ctx.clearRect(0, 0, size, size)
      // Rise up smoothly from below the bottom rim during the sleep opening
      const yOffset = (1 - rise) * size * 0.58
      ctx.translate(size / 2, size / 2 + yOffset)
      ctx.scale(scalePop, scalePop)
      ctx.translate(-size / 2, -size / 2)
      renderWolf(ctx, pose, size, size, { time: elapsed, bodyYaw: effectiveYaw })
      ctx.restore()

      if (elapsed < TOTAL_SEC) {
        raf = requestAnimationFrame(frame)
      } else if (!finished) {
        finished = true
        doneRef.current?.()
      }
    }

    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [size])

  const label = {
    sleep: '熟睡潜入',
    stretch: '拱背伸懒腰',
    wake: '起身转身',
    happy: '欢快招呼',
    emblem: '化作徽标',
  }[phaseLabel]

  return (
    <div
      className={['relative flex items-center justify-center overflow-hidden rounded-3xl select-none', className]
        .filter(Boolean)
        .join(' ')}
      style={{ width: size, height: size }}
    >
      {/* Subtle twilight glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-[14%] rounded-full blur-2xl transition-opacity duration-500"
        style={{
          background: showEmblem
            ? 'radial-gradient(circle, rgb(231 195 178 / 0.42) 0%, rgb(141 128 179 / 0.34) 50%, transparent 76%)'
            : 'radial-gradient(circle, rgb(141 128 179 / 0.28) 0%, rgb(61 55 104 / 0.14) 52%, transparent 76%)',
        }}
      />

      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Procedural 3D wolf breakout animation"
        style={{ width: size, height: size }}
        className={[
          'relative block transition-all duration-500 ease-out',
          showEmblem ? 'scale-75 opacity-0' : 'scale-100 opacity-100',
        ].join(' ')}
      />

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-center transition-all duration-500 ease-[cubic-bezier(0.22,1.18,0.36,1)]"
        style={{
          opacity: showEmblem ? 1 : 0,
          transform: showEmblem ? 'scale(1)' : 'scale(0.68) translateY(14px)',
        }}
      >
        <img
          src={appIconDuskSvg}
          alt=""
          draggable={false}
          className="size-[52%] drop-shadow-[0_18px_36px_rgba(20,16,38,0.68)] select-none"
        />
      </div>

      <span className="pointer-events-none absolute bottom-2 rounded-full bg-black/35 px-2.5 py-0.5 text-[11px] font-medium text-[#e7c3b2] backdrop-blur-sm">
        {label}
      </span>
    </div>
  )
}
