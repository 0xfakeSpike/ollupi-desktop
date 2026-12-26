// React host for the real-time 3D SDF + Marching Squares Dusk Wolf engine.
// Handles DPR scaling, smooth 60fps animation loop, reduced-motion, cursor
// gaze tracking, and playful click-to-pet happy tail wagging.

import { useEffect, useRef, useState } from 'react'
import { renderWolf, WolfAnimator, type WolfState } from './wolfEngine'
import { WolfStatusPill, type WolfStatusTone } from './WolfStatusPill'

function wrapAngleDiff(target: number, current: number): number {
  let d = (target - current) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return d
}

export function WolfCanvas({
  pose,
  size = 84,
  yawDeg,
  trackCursor = true,
  interactive = true,
  className,
}: {
  pose: WolfState
  size?: number
  /** Optional explicit 3D turntable yaw in degrees (0-360). When undefined in
   *  'turn' mode, spins smoothly 360°; otherwise gently faces the cursor. */
  yawDeg?: number
  trackCursor?: boolean
  interactive?: boolean
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animRef = useRef<WolfAnimator | null>(null)
  const gazeRef = useRef({ x: 0, y: 0 })
  const poseRef = useRef<WolfState>(pose)
  const yawRef = useRef<number | undefined>(yawDeg)
  const trackRef = useRef<boolean>(trackCursor)
  const currentYawRef = useRef<number>(Math.PI / 2)
  const [petting, setPetting] = useState(false)

  const activePose: WolfState = petting ? 'happy' : pose
  poseRef.current = activePose
  yawRef.current = yawDeg
  trackRef.current = trackCursor

  useEffect(() => {
    if (!animRef.current) animRef.current = new WolfAnimator(activePose)
    else animRef.current.setState(activePose)
  }, [activePose])

  useEffect(() => {
    if (!trackCursor) {
      gazeRef.current = { x: 0, y: 0 }
      return
    }
    const onMove = (e: PointerEvent) => {
      const rect = canvasRef.current?.getBoundingClientRect()
      if (!rect) return
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height * 0.45
      gazeRef.current = {
        x: Math.max(-1, Math.min(1, (e.clientX - cx) / Math.max(180, rect.width * 2))),
        y: Math.max(-1, Math.min(1, (e.clientY - cy) / Math.max(160, rect.height * 2))),
      }
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [trackCursor])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    if (!animRef.current) animRef.current = new WolfAnimator(activePose)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      const t = animRef.current!.getTime()
      const p = animRef.current!.step(reduced ? 0 : dt, gazeRef.current.x, gazeRef.current.y)
      let targetYaw: number
      if (yawRef.current !== undefined) {
        targetYaw = (yawRef.current * Math.PI) / 180
      } else if (poseRef.current === 'turn') {
        targetYaw = t * 1.35
      } else if (poseRef.current === 'sleep') {
        targetYaw = 0.15
      } else if (trackRef.current) {
        const dx = gazeRef.current.x
        const dy = gazeRef.current.y
        const dz = Math.max(0.36, 0.56 + dy * 0.18)
        targetYaw = Math.atan2(dz, dx) - p.headYaw
      } else {
        targetYaw = 0
      }
      const diff = poseRef.current === 'turn' ? targetYaw - currentYawRef.current : wrapAngleDiff(targetYaw, currentYawRef.current)
      currentYawRef.current += diff * Math.min(1, dt * 6)
      renderWolf(ctx, p, size, size, { time: t, bodyYaw: currentYawRef.current })
      if (!reduced) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [size])

  const pet = () => {
    if (!interactive) return
    setPetting(true)
    setTimeout(() => setPetting(false), 1800)
  }

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Ollupi wolf companion"
      onClick={pet}
      style={{ width: size, height: size }}
      className={[interactive ? 'cursor-pointer' : 'pointer-events-none', 'block select-none', className]
        .filter(Boolean)
        .join(' ')}
    />
  )
}

let playedComposerIntro = false

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return 1 - (1 - c) ** 3
}

/** Bounded circular chase companion: plays a one-time wake-up leap from below
 *  directly onto the composer top-right perch, then stays in a small 2.5D
 *  circle around its anchor, gently trotting toward the cursor. */
export function RoamingWolf({
  pose,
  size = 72,
  radius = 26,
  interactive = true,
  statusLabel,
  statusTone = 'normal',
  onStatusClick,
  className,
}: {
  pose: WolfState
  size?: number
  radius?: number
  interactive?: boolean
  statusLabel?: string
  statusTone?: WolfStatusTone
  onStatusClick?: () => void
  className?: string
}) {
  const anchorRef = useRef<HTMLDivElement>(null)
  const runnerRef = useRef<HTMLDivElement>(null)
  const stateRef = useRef<{ x: number; y: number; tx: number; ty: number; chasing: boolean; dir: 1 | -1 }>({
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    chasing: false,
    dir: -1,
  })
  const [chase, setChase] = useState<{ active: boolean; dir: 1 | -1 }>({ active: false, dir: -1 })
  const [intro, setIntro] = useState<{ pose: WolfState; yawDeg?: number } | null>(null)

  useEffect(() => {
    const anchor = anchorRef.current
    const runner = runnerRef.current
    if (!anchor || !runner) return

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const shouldIntro = !playedComposerIntro && !reduced
    if (shouldIntro) playedComposerIntro = true
    const introStart = performance.now()
    let introDone = !shouldIntro
    let lastIntroPhase: WolfState | null = null

    const onMove = (e: PointerEvent) => {
      if (reduced) return
      const rect = anchor.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      const dx = e.clientX - cx
      const dy = (e.clientY - cy) * 0.45
      const dist = Math.hypot(dx, dy)
      const scale = dist > radius ? radius / dist : 1
      stateRef.current.tx = dx * scale
      stateRef.current.ty = dy * scale * 0.55
    }

    window.addEventListener('pointermove', onMove, { passive: true })

    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now

      if (!introDone) {
        const elapsed = (now - introStart) / 1000
        let x = 0
        let y = 0
        let sx = 1
        let sy = 1
        let phase: WolfState = 'sleep'
        let yawDeg: number | undefined = 18

        if (elapsed < 0.65) {
          phase = 'sleep'
          const p = easeOutCubic(elapsed / 0.65)
          x = -168
          y = 148 - p * 46
          yawDeg = 10
        } else if (elapsed < 1.3) {
          phase = 'stretch'
          x = -168
          y = 102
          yawDeg = 16
        } else if (elapsed < 1.7) {
          phase = 'wake'
          const p = (elapsed - 1.3) / 0.4
          x = -168
          y = 102 + Math.sin(p * Math.PI) * 8
          sx = 1 + Math.sin(p * Math.PI) * 0.08
          sy = 1 - Math.sin(p * Math.PI) * 0.08
          yawDeg = 20
        } else if (elapsed < 2.38) {
          phase = 'trot'
          const p = (elapsed - 1.7) / 0.68
          const ease = easeOutCubic(p)
          x = -168 * (1 - ease)
          // Parabolic leap arc soaring up and landing cleanly on the composer rim
          y = 102 * (1 - ease) - Math.sin(p * Math.PI) * 96
          sx = 0.94 + Math.sin(p * Math.PI) * 0.12
          sy = 1.06 - Math.sin(p * Math.PI) * 0.08
          yawDeg = 22
        } else if (elapsed < 2.95) {
          phase = 'happy'
          const p = (elapsed - 2.38) / 0.57
          const bounce = Math.sin(p * Math.PI * 2) * Math.exp(-p * 4)
          x = 0
          y = 0
          sx = 1 + bounce * 0.14
          sy = 1 - bounce * 0.14
          yawDeg = undefined
        } else {
          introDone = true
          stateRef.current.x = 0
          stateRef.current.y = 0
          runner.style.transform = 'translate3d(0px, 0px, 0) scale(1, 1)'
          setIntro(null)
        }

        if (!introDone) {
          runner.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`
          if (lastIntroPhase !== phase) {
            lastIntroPhase = phase
            setIntro({ pose: phase, yawDeg })
          }
          raf = requestAnimationFrame(tick)
          return
        }
      }

      const st = stateRef.current
      const dx = st.tx - st.x
      const dy = st.ty - st.y
      const dist = Math.hypot(dx, dy)

      if (!reduced && dist > (st.chasing ? 3 : 8)) {
        const dir: 1 | -1 = Math.abs(dx) > 1 ? (dx >= 0 ? 1 : -1) : st.dir
        const speed = Math.max(48, Math.min(130, dist * 4))
        const step = Math.min(dist, speed * dt)
        st.x += (dx / dist) * step
        st.y += (dy / dist) * step
        runner.style.transform = `translate3d(${st.x.toFixed(1)}px, ${st.y.toFixed(1)}px, 0)`
        if (!st.chasing || st.dir !== dir) {
          st.chasing = true
          st.dir = dir
          setChase({ active: true, dir })
        }
      } else if (st.chasing) {
        st.chasing = false
        setChase({ active: false, dir: st.dir })
      }

      if (!reduced) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
    }
  }, [radius])

  return (
    <div
      ref={anchorRef}
      className={['pointer-events-none relative flex items-center justify-center', className].filter(Boolean).join(' ')}
      style={{ width: size, height: size }}
    >
      <div
        ref={runnerRef}
        className="pointer-events-auto relative will-change-transform"
        style={{ width: size, height: size }}
      >
        {statusLabel && (
          <div className="pointer-events-none absolute top-1/2 right-full mr-1.5 -translate-y-1/2">
            <WolfStatusPill label={statusLabel} tone={statusTone} onClick={onStatusClick} />
          </div>
        )}
        <WolfCanvas
          pose={intro ? intro.pose : chase.active ? 'trot' : pose}
          yawDeg={intro ? intro.yawDeg : chase.active ? (chase.dir === 1 ? 18 : 162) : undefined}
          size={size}
          trackCursor
          interactive={interactive}
        />
      </div>
    </div>
  )
}
