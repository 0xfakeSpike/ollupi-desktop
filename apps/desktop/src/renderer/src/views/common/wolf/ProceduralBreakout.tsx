// Pure-code procedural 3D SDF entrance animation (zero video/sprite assets).
// Ends with a playful leap & squash-and-stretch landing into `sit`, matching
// the real RoamingWolf jump-to-composer entrance (no icon morph).
//   0.00-0.75s  sleep   (rises gently over the bottom rim with floating z z)
//   0.75-1.55s  stretch (arches back lazily, turns slightly right)
//   1.55-2.05s  wake    (rises up, crouches briefly to prepare takeoff)
//   2.05-2.75s  trot    (parabolic leap arc upward and onto its perch)
//   2.75-3.45s  happy   (landing squash bounce + rapid tail wag facing front)
//   3.45-4.10s  sit     (settles calmly, ready to follow the cursor)

import { useEffect, useRef, useState } from 'react'
import { renderWolf, WolfAnimator, type WolfState } from './wolfEngine'

const TOTAL_SEC = 4.1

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
  const [phaseLabel, setPhaseLabel] = useState<'sleep' | 'stretch' | 'wake' | 'leap' | 'happy' | 'sit'>('sleep')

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
    let lastPhase: 'sleep' | 'stretch' | 'wake' | 'leap' | 'happy' | 'sit' = 'sleep'

    const setPhase = (p: typeof lastPhase) => {
      if (lastPhase !== p) {
        lastPhase = p
        setPhaseLabel(p)
      }
    }

    const frame = (now: number) => {
      const elapsed = (now - start) / 1000
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now

      let state: WolfState
      let bodyYaw: number
      let xOffset = 0
      let yOffset = 0
      let scaleX = 1
      let scaleY = 1

      if (elapsed < 0.75) {
        state = 'sleep'
        bodyYaw = 0.08
        const p = easeOutCubic(elapsed / 0.75)
        xOffset = -size * 0.18
        yOffset = (1 - p) * size * 0.42 + size * 0.08
        setPhase('sleep')
      } else if (elapsed < 1.55) {
        state = 'stretch'
        const p = (elapsed - 0.75) / 0.8
        bodyYaw = lerp(0.08, 0.42, easeOutCubic(p))
        xOffset = -size * 0.18
        yOffset = size * 0.08
        setPhase('stretch')
      } else if (elapsed < 2.05) {
        state = 'wake'
        const p = (elapsed - 1.55) / 0.5
        bodyYaw = lerp(0.42, 0.55, easeOutCubic(p))
        xOffset = -size * 0.18
        yOffset = size * 0.08 + Math.sin(p * Math.PI) * size * 0.04
        scaleX = 1 + Math.sin(p * Math.PI) * 0.08
        scaleY = 1 - Math.sin(p * Math.PI) * 0.08
        setPhase('wake')
      } else if (elapsed < 2.75) {
        state = 'trot'
        const p = (elapsed - 2.05) / 0.7
        const ease = easeOutCubic(p)
        xOffset = lerp(-size * 0.18, 0, ease)
        yOffset = lerp(size * 0.08, 0, ease) - Math.sin(p * Math.PI) * size * 0.28
        scaleX = 0.94 + Math.sin(p * Math.PI) * 0.12
        scaleY = 1.06 - Math.sin(p * Math.PI) * 0.08
        bodyYaw = lerp(0.55, 0.38, ease)
        setPhase('leap')
      } else if (elapsed < 3.45) {
        state = 'happy'
        const p = (elapsed - 2.75) / 0.7
        const bounce = Math.sin(p * Math.PI * 2) * Math.exp(-p * 4)
        scaleX = 1 + bounce * 0.14
        scaleY = 1 - bounce * 0.14
        bodyYaw = Math.PI / 2
        setPhase('happy')
      } else {
        state = 'sit'
        bodyYaw = Math.PI / 2
        setPhase('sit')
      }

      anim.setState(state)
      const pose = anim.step(dt, 0, 0)
      const effectiveYaw = elapsed >= 2.75 ? Math.PI / 2 - pose.headYaw : bodyYaw

      ctx.save()
      ctx.clearRect(0, 0, size, size)
      ctx.translate(size / 2 + xOffset, size / 2 + yOffset)
      ctx.scale(scaleX, scaleY)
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
    wake: '起身蓄力',
    leap: '跃向落点',
    happy: '落地摇尾',
    sit: '就位待命',
  }[phaseLabel]

  return (
    <div
      className={['relative flex items-center justify-center overflow-hidden rounded-3xl select-none', className]
        .filter(Boolean)
        .join(' ')}
      style={{ width: size, height: size }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-[14%] rounded-full blur-2xl"
        style={{
          background: 'radial-gradient(circle, rgb(141 128 179 / 0.28) 0%, rgb(61 55 104 / 0.14) 52%, transparent 76%)',
        }}
      />

      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Procedural 3D wolf leap entrance animation"
        style={{ width: size, height: size }}
        className="relative block"
      />

      <span className="pointer-events-none absolute bottom-2 rounded-full bg-black/35 px-2.5 py-0.5 text-[11px] font-medium text-[#e7c3b2] backdrop-blur-sm">
        {label}
      </span>
    </div>
  )
}
