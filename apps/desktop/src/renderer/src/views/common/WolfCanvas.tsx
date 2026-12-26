// React host for the real-time 3D SDF + Marching Squares Dusk Wolf engine.
// Handles DPR scaling, smooth 60fps animation loop, reduced-motion, cursor
// gaze tracking, and playful click-to-pet happy tail wagging.

import { useEffect, useRef, useState } from 'react'
import { renderWolf, WolfAnimator, type WolfState } from './wolfEngine'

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
  const currentYawRef = useRef<number>(0)
  const [petting, setPetting] = useState(false)

  const activePose: WolfState = petting ? 'happy' : pose
  poseRef.current = activePose
  yawRef.current = yawDeg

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
      const targetYaw =
        yawRef.current !== undefined
          ? (yawRef.current * Math.PI) / 180
          : poseRef.current === 'turn'
            ? t * 1.35
            : gazeRef.current.x * 0.42
      currentYawRef.current += (targetYaw - currentYawRef.current) * Math.min(1, dt * 8)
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
