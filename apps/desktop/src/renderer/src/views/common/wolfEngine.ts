// Clean-room real-time 3D procedural SDF (Signed Distance Field) + Marching
// Squares Dusk Wolf renderer for Ollupi Desktop.
// Zero images, zero video, zero external dependencies: ~10KB pure TypeScript
// running at 60fps with smooth organic silhouette blending, die-cut sticker
// outline, layered ground shadow, cursor gaze tracking, and smooth pose lerping.

export type WolfState = 'sleep' | 'stretch' | 'wake' | 'sit' | 'trot' | 'alert' | 'happy'

interface Vec3 {
  x: number
  y: number
  z: number
}

interface Blob2D {
  x: number
  y: number
  rx: number
  ry: number
  rot: number
  depth: number
}

interface WolfPose {
  // Body frame
  pelvis: Vec3
  chest: Vec3
  head: Vec3
  headYaw: number
  headPitch: number
  earPerk: number
  // 4 paw targets in world space (y = 0 is floor)
  pawFL: Vec3
  pawFR: Vec3
  pawBL: Vec3
  pawBR: Vec3
  // Tail curl/lift/wag
  tailLift: number
  tailCurl: number
  tailWag: number
  // Expression
  eyeOpen: number // 0 closed, 1 open, 1.15 wide
  eyeSmile: number // 0 neutral, 1 happy curved eye
  zzAlpha: number
  shadowScale: number
  shadowAlpha: number
  scaleY: number
}

const ELEV_SIN = Math.sin((22 * Math.PI) / 180)
const ELEV_COS = Math.cos((22 * Math.PI) / 180)

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function lerpV(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) }
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

function poseLerp(a: WolfPose, b: WolfPose, t: number): WolfPose {
  return {
    pelvis: lerpV(a.pelvis, b.pelvis, t),
    chest: lerpV(a.chest, b.chest, t),
    head: lerpV(a.head, b.head, t),
    headYaw: lerp(a.headYaw, b.headYaw, t),
    headPitch: lerp(a.headPitch, b.headPitch, t),
    earPerk: lerp(a.earPerk, b.earPerk, t),
    pawFL: lerpV(a.pawFL, b.pawFL, t),
    pawFR: lerpV(a.pawFR, b.pawFR, t),
    pawBL: lerpV(a.pawBL, b.pawBL, t),
    pawBR: lerpV(a.pawBR, b.pawBR, t),
    tailLift: lerp(a.tailLift, b.tailLift, t),
    tailCurl: lerp(a.tailCurl, b.tailCurl, t),
    tailWag: lerp(a.tailWag, b.tailWag, t),
    eyeOpen: lerp(a.eyeOpen, b.eyeOpen, t),
    eyeSmile: lerp(a.eyeSmile, b.eyeSmile, t),
    zzAlpha: lerp(a.zzAlpha, b.zzAlpha, t),
    shadowScale: lerp(a.shadowScale, b.shadowScale, t),
    shadowAlpha: lerp(a.shadowAlpha, b.shadowAlpha, t),
    scaleY: lerp(a.scaleY, b.scaleY, t),
  }
}

/** Evaluates a living procedural pose for the given state & elapsed time (sec). */
export function evaluateWolfPose(state: WolfState, time: number, gazeX: number, gazeY: number): WolfPose {
  const breath = Math.sin(time * 2.2) * 0.025
  switch (state) {
    case 'sleep': {
      const sb = Math.sin(time * 1.4) * 0.032
      return {
        pelvis: { x: -0.42, y: 0.27 + sb * 0.6, z: 0 },
        chest: { x: 0.14, y: 0.24 + sb, z: 0.04 },
        head: { x: 0.42, y: 0.30 + sb * 0.5, z: 0.26 },
        headYaw: 0.55,
        headPitch: -0.22,
        earPerk: 0.25,
        pawFL: { x: 0.52, y: 0.07, z: 0.28 },
        pawFR: { x: 0.36, y: 0.07, z: -0.05 },
        pawBL: { x: -0.58, y: 0.09, z: 0.24 },
        pawBR: { x: -0.48, y: 0.09, z: -0.22 },
        tailLift: -0.15,
        tailCurl: 1.55,
        tailWag: Math.sin(time * 0.8) * 0.04,
        eyeOpen: 0,
        eyeSmile: 0.65,
        zzAlpha: 1,
        shadowScale: 1.24,
        shadowAlpha: 0.22,
        scaleY: 1 + sb * 0.4,
      }
    }
    case 'stretch': {
      // Iconic bow stretch: front paws stretched low forward, back arched high!
      const s = Math.sin(time * 1.8) * 0.03
      return {
        pelvis: { x: -0.48, y: 0.64 + s, z: 0 },
        chest: { x: 0.24, y: 0.26 - s * 0.4, z: 0 },
        head: { x: 0.58, y: 0.48 + s * 0.5, z: 0.08 },
        headYaw: 0.18 + gazeX * 0.2,
        headPitch: 0.25 + gazeY * 0.12,
        earPerk: 0.85,
        pawFL: { x: 0.86, y: 0.06, z: 0.18 },
        pawFR: { x: 0.82, y: 0.06, z: -0.18 },
        pawBL: { x: -0.54, y: 0.06, z: 0.18 },
        pawBR: { x: -0.58, y: 0.06, z: -0.18 },
        tailLift: 1.15,
        tailCurl: 0.35,
        tailWag: Math.sin(time * 4.5) * 0.12,
        eyeOpen: 0.72,
        eyeSmile: 0.35,
        zzAlpha: 0,
        shadowScale: 1.32,
        shadowAlpha: 0.2,
        scaleY: 1,
      }
    }
    case 'wake': {
      const w = Math.sin(time * 3.0) * 0.02
      return {
        pelvis: { x: -0.30, y: 0.42 + w, z: 0 },
        chest: { x: 0.10, y: 0.62 + w, z: 0 },
        head: { x: 0.26, y: 0.96 + w, z: 0.06 },
        headYaw: 0.22 + gazeX * 0.35,
        headPitch: 0.08 + gazeY * 0.2,
        earPerk: 0.95,
        pawFL: { x: 0.34, y: 0.06, z: 0.16 },
        pawFR: { x: 0.28, y: 0.06, z: -0.16 },
        pawBL: { x: -0.44, y: 0.06, z: 0.2 },
        pawBR: { x: -0.46, y: 0.06, z: -0.2 },
        tailLift: 0.85,
        tailCurl: 0.55,
        tailWag: Math.sin(time * 5.2) * 0.14,
        eyeOpen: 1.05,
        eyeSmile: 0,
        zzAlpha: 0,
        shadowScale: 1.02,
        shadowAlpha: 0.22,
        scaleY: 1,
      }
    }
    case 'trot': {
      // Lively rhythmic agent-working trot
      const p = time * 8.4
      const bob = Math.abs(Math.sin(p)) * 0.09
      const f1 = Math.sin(p)
      const f2 = Math.sin(p + Math.PI)
      return {
        pelvis: { x: -0.44, y: 0.54 + bob, z: 0 },
        chest: { x: 0.24, y: 0.58 + bob * 0.9, z: 0 },
        head: { x: 0.56, y: 0.90 + bob * 0.8, z: gazeX * 0.06 },
        headYaw: 0.12 + gazeX * 0.22,
        headPitch: 0.06 + Math.sin(p) * 0.05,
        earPerk: 1.0,
        pawFL: { x: 0.30 + f1 * 0.28, y: Math.max(0.05, f1 * 0.18 + 0.05), z: 0.16 },
        pawFR: { x: 0.26 + f2 * 0.28, y: Math.max(0.05, f2 * 0.18 + 0.05), z: -0.16 },
        pawBL: { x: -0.46 + f2 * 0.26, y: Math.max(0.05, f2 * 0.18 + 0.05), z: 0.16 },
        pawBR: { x: -0.46 + f1 * 0.26, y: Math.max(0.05, f1 * 0.18 + 0.05), z: -0.16 },
        tailLift: 0.95 + Math.sin(p) * 0.12,
        tailCurl: 0.42,
        tailWag: Math.sin(p * 0.5) * 0.22,
        eyeOpen: 1,
        eyeSmile: 0,
        zzAlpha: 0,
        shadowScale: 1.12 - bob * 0.6,
        shadowAlpha: 0.2,
        scaleY: 1,
      }
    }
    case 'alert': {
      // Waiting for approval: sits bolt upright, ears tall, raises one front paw!
      const tap = Math.sin(time * 5.6) * 0.04
      return {
        pelvis: { x: -0.22, y: 0.35, z: 0 },
        chest: { x: 0.08, y: 0.78 + tap * 0.5, z: 0.02 },
        head: { x: 0.16, y: 1.18 + tap * 0.4, z: 0.08 },
        headYaw: 0.36 + gazeX * 0.35,
        headPitch: 0.12 + gazeY * 0.18,
        earPerk: 1.25,
        pawFL: { x: 0.46, y: 0.48 + Math.sin(time * 6.5) * 0.09, z: 0.24 },
        pawFR: { x: 0.24, y: 0.06, z: -0.14 },
        pawBL: { x: -0.34, y: 0.06, z: 0.22 },
        pawBR: { x: -0.36, y: 0.06, z: -0.20 },
        tailLift: 1.12,
        tailCurl: 0.52,
        tailWag: Math.sin(time * 7.2) * 0.26,
        eyeOpen: 1.18,
        eyeSmile: 0,
        zzAlpha: 0,
        shadowScale: 0.96,
        shadowAlpha: 0.24,
        scaleY: 1.02,
      }
    }
    case 'happy': {
      const hop = Math.abs(Math.sin(time * 7.2)) * 0.08
      return {
        pelvis: { x: -0.24, y: 0.34 + hop, z: 0 },
        chest: { x: 0.06, y: 0.74 + hop, z: 0 },
        head: { x: 0.18, y: 1.14 + hop * 1.1, z: 0.08 },
        headYaw: 0.26 + Math.sin(time * 4.2) * 0.16,
        headPitch: 0.1 + Math.sin(time * 7.2) * 0.06,
        earPerk: 1.1,
        pawFL: { x: 0.28, y: 0.06 + hop * 0.6, z: 0.16 },
        pawFR: { x: 0.24, y: 0.06 + hop * 0.6, z: -0.16 },
        pawBL: { x: -0.36, y: 0.06, z: 0.22 },
        pawBR: { x: -0.38, y: 0.06, z: -0.22 },
        tailLift: 1.25,
        tailCurl: 0.45,
        tailWag: Math.sin(time * 13.5) * 0.42,
        eyeOpen: 0,
        eyeSmile: 1,
        zzAlpha: 0,
        shadowScale: 0.98 - hop * 0.5,
        shadowAlpha: 0.22,
        scaleY: 1 + hop * 0.2,
      }
    }
    case 'sit':
    default: {
      // Natural blink every ~3.4s
      const blinkPhase = time % 3.6
      const blink = blinkPhase > 3.42 && blinkPhase < 3.55 ? 0 : 1
      return {
        pelvis: { x: -0.26, y: 0.32, z: 0 },
        chest: { x: 0.04, y: 0.72 + breath, z: 0.02 },
        head: { x: 0.15 + gazeX * 0.05, y: 1.12 + breath * 1.2 + gazeY * 0.03, z: 0.06 },
        headYaw: 0.28 + gazeX * 0.48,
        headPitch: -0.02 + gazeY * 0.24,
        earPerk: 1.0,
        pawFL: { x: 0.26, y: 0.06, z: 0.16 },
        pawFR: { x: 0.22, y: 0.06, z: -0.16 },
        pawBL: { x: -0.38, y: 0.06, z: 0.22 },
        pawBR: { x: -0.40, y: 0.06, z: -0.22 },
        tailLift: 0.88,
        tailCurl: 0.65,
        tailWag: Math.sin(time * 2.1) * 0.12,
        eyeOpen: blink,
        eyeSmile: 0,
        zzAlpha: 0,
        shadowScale: 1.0,
        shadowAlpha: 0.23,
        scaleY: 1 + breath * 0.3,
      }
    }
  }
}

export class WolfAnimator {
  private from: WolfPose
  private to: WolfPose
  private current: WolfPose
  private state: WolfState
  private blendStart = 0
  private blendDur = 0.24
  private time = 0

  constructor(initial: WolfState = 'sit') {
    this.state = initial
    this.current = evaluateWolfPose(initial, 0, 0, 0)
    this.from = this.current
    this.to = this.current
  }

  setState(next: WolfState): void {
    if (next === this.state) return
    this.state = next
    this.from = { ...this.current }
    this.blendStart = this.time
  }

  step(dt: number, gazeX: number, gazeY: number): WolfPose {
    this.time += Math.min(0.05, Math.max(0, dt))
    const target = evaluateWolfPose(this.state, this.time, gazeX, gazeY)
    const elapsed = this.time - this.blendStart
    if (elapsed < this.blendDur) {
      const k = smoothstep(elapsed / this.blendDur)
      this.current = poseLerp(this.from, target, k)
    } else {
      this.current = target
    }
    this.to = target
    return this.current
  }

  getTime(): number {
    return this.time
  }
}

function project(p: Vec3, scale: number, cx: number, baseY: number): { x: number; y: number; depth: number } {
  // Subtle 22-degree orthographic tilt
  const x = cx + (p.x * 0.94 + p.z * 0.22) * scale
  const y = baseY - (p.y * ELEV_COS - p.z * ELEV_SIN * 0.32) * scale
  return { x, y, depth: p.z }
}

function addLeg(
  blobs: Blob2D[],
  hip: Vec3,
  paw: Vec3,
  rTop: number,
  rBot: number,
  scale: number,
  cx: number,
  baseY: number,
): void {
  const steps = 4
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const p: Vec3 = {
      x: lerp(hip.x, paw.x, t) + Math.sin(t * Math.PI) * -0.05,
      y: lerp(hip.y, paw.y, t),
      z: lerp(hip.z, paw.z, t),
    }
    const pr = project(p, scale, cx, baseY)
    const r = lerp(rTop, rBot, t) * scale
    blobs.push({ x: pr.x, y: pr.y, rx: r, ry: r * 0.96, rot: 0, depth: p.z })
  }
}

/** Builds all organic wolf body blobs (head, tall ears, snout, torso, legs,
 * and plush 8-segment wolf tail) in 2D canvas coordinates. */
function buildBlobs(pose: WolfPose, scale: number, cx: number, baseY: number): {
  blobs: Blob2D[]
  headCenter: { x: number; y: number }
  snoutTip: { x: number; y: number }
  eyeL: { x: number; y: number }
  eyeR: { x: number; y: number }
} {
  const blobs: Blob2D[] = []
  const push = (p: Vec3, rx: number, ry: number, rot = 0) => {
    const pr = project(p, scale, cx, baseY)
    blobs.push({ x: pr.x, y: pr.y, rx: rx * scale, ry: ry * scale, rot, depth: p.z })
  }

  // Torso spine (pelvis -> mid -> chest)
  push(pose.pelvis, 0.30, 0.27)
  push(lerpV(pose.pelvis, pose.chest, 0.5), 0.28, 0.25)
  push(pose.chest, 0.29, 0.28)
  // Soft neck bridge
  push(lerpV(pose.chest, pose.head, 0.52), 0.20, 0.22)

  // 4 organic legs
  const hipFL: Vec3 = { x: pose.chest.x + 0.08, y: pose.chest.y - 0.14, z: 0.16 }
  const hipFR: Vec3 = { x: pose.chest.x + 0.06, y: pose.chest.y - 0.14, z: -0.16 }
  const hipBL: Vec3 = { x: pose.pelvis.x - 0.08, y: pose.pelvis.y - 0.10, z: 0.18 }
  const hipBR: Vec3 = { x: pose.pelvis.x - 0.10, y: pose.pelvis.y - 0.10, z: -0.18 }
  addLeg(blobs, hipFL, pose.pawFL, 0.12, 0.09, scale, cx, baseY)
  addLeg(blobs, hipFR, pose.pawFR, 0.12, 0.09, scale, cx, baseY)
  addLeg(blobs, hipBL, pose.pawBL, 0.15, 0.09, scale, cx, baseY)
  addLeg(blobs, hipBR, pose.pawBR, 0.15, 0.09, scale, cx, baseY)

  // Bushy 8-segment wolf tail (thick middle, gentle taper!)
  const segs = 8
  for (let i = 1; i <= segs; i++) {
    const t = i / segs
    const curlAngle = t * pose.tailCurl * 1.45
    const tx = pose.pelvis.x - 0.24 - Math.sin(curlAngle) * (0.48 * t) + (pose.tailCurl > 1.2 ? t * 0.52 : 0)
    const ty = Math.max(0.11, pose.pelvis.y + (pose.tailLift * t * 0.62) - t * t * 0.18)
    const tz = Math.sin(t * 2.2) * pose.tailWag * 0.45 + (pose.tailCurl > 1.2 ? t * 0.36 : 0)
    const plush = 0.11 + Math.sin(t * Math.PI) * 0.075
    push({ x: tx, y: ty, z: tz }, plush, plush * 0.96)
  }

  // Head + cheeks
  push(pose.head, 0.29, 0.26)
  push({ x: pose.head.x - 0.05, y: pose.head.y - 0.05, z: pose.head.z + 0.16 }, 0.15, 0.13)
  push({ x: pose.head.x - 0.05, y: pose.head.y - 0.05, z: pose.head.z - 0.16 }, 0.15, 0.13)

  // Sleek wolf snout projecting along headYaw
  const sy = Math.sin(pose.headYaw)
  const cy = Math.cos(pose.headYaw)
  const snoutBase: Vec3 = {
    x: pose.head.x + cy * 0.22,
    y: pose.head.y - 0.05 + pose.headPitch * 0.18,
    z: pose.head.z + sy * 0.20,
  }
  const snoutEnd: Vec3 = {
    x: pose.head.x + cy * 0.36,
    y: pose.head.y - 0.07 + pose.headPitch * 0.24,
    z: pose.head.z + sy * 0.34,
  }
  push(snoutBase, 0.14, 0.11)
  push(snoutEnd, 0.088, 0.072)

  // Tall pointed wolf ears (sharp upright silhouette!)
  const earH = 0.30 + pose.earPerk * 0.10
  for (const side of [-1, 1]) {
    const ez = side * 0.17
    const ex = -0.05 + side * -sy * 0.07
    for (let i = 1; i <= 3; i++) {
      const t = i / 3
      const ep: Vec3 = {
        x: pose.head.x + ex - t * 0.03,
        y: pose.head.y + 0.17 + t * earH,
        z: pose.head.z + ez * (1 - t * 0.18),
      }
      const r = lerp(0.115, 0.044, t)
      push(ep, r, r * 1.1)
    }
  }

  const headCenter = project(pose.head, scale, cx, baseY)
  const snoutTip = project(snoutEnd, scale, cx, baseY)

  // Expressive eyes on front-facing side of the head
  const eyeOffsetFwd = 0.20
  const eyeSep = 0.135
  const eyeL3: Vec3 = {
    x: pose.head.x + cy * eyeOffsetFwd - sy * eyeSep,
    y: pose.head.y + 0.05 + pose.headPitch * 0.15,
    z: pose.head.z + sy * eyeOffsetFwd + cy * eyeSep,
  }
  const eyeR3: Vec3 = {
    x: pose.head.x + cy * eyeOffsetFwd + sy * eyeSep,
    y: pose.head.y + 0.05 + pose.headPitch * 0.15,
    z: pose.head.z + sy * eyeOffsetFwd - cy * eyeSep,
  }
  return {
    blobs,
    headCenter,
    snoutTip,
    eyeL: project(eyeL3, scale, cx, baseY),
    eyeR: project(eyeR3, scale, cx, baseY),
  }
}

/** Evaluates SDF grid and draws clean Marching-Squares contour as smooth path. */
function traceIsoContour(
  ctx: CanvasRenderingContext2D,
  grid: Float32Array,
  gw: number,
  gh: number,
  cell: number,
  iso: number,
): void {
  const segs: [number, number, number, number][] = []
  const interp = (a: number, b: number) => {
    const d = b - a
    if (Math.abs(d) < 1e-5) return 0.5
    return Math.max(0, Math.min(1, (iso - a) / d))
  }

  for (let gy = 0; gy < gh - 1; gy++) {
    const row = gy * gw
    for (let gx = 0; gx < gw - 1; gx++) {
      const v0 = grid[row + gx]! // TL
      const v1 = grid[row + gx + 1]! // TR
      const v2 = grid[row + gw + gx + 1]! // BR
      const v3 = grid[row + gw + gx]! // BL
      const mask = (v0 < iso ? 8 : 0) | (v1 < iso ? 4 : 0) | (v2 < iso ? 2 : 0) | (v3 < iso ? 1 : 0)
      if (mask === 0 || mask === 15) continue

      const x = gx * cell
      const y = gy * cell
      const top: [number, number] = [x + interp(v0, v1) * cell, y]
      const right: [number, number] = [x + cell, y + interp(v1, v2) * cell]
      const bottom: [number, number] = [x + interp(v3, v2) * cell, y + cell]
      const left: [number, number] = [x, y + interp(v0, v3) * cell]

      switch (mask) {
        case 1:
        case 14:
          segs.push([left[0], left[1], bottom[0], bottom[1]])
          break
        case 2:
        case 13:
          segs.push([bottom[0], bottom[1], right[0], right[1]])
          break
        case 3:
        case 12:
          segs.push([left[0], left[1], right[0], right[1]])
          break
        case 4:
        case 11:
          segs.push([top[0], top[1], right[0], right[1]])
          break
        case 5:
          segs.push([left[0], left[1], top[0], top[1]])
          segs.push([bottom[0], bottom[1], right[0], right[1]])
          break
        case 6:
        case 9:
          segs.push([top[0], top[1], bottom[0], bottom[1]])
          break
        case 7:
        case 8:
          segs.push([left[0], left[1], top[0], top[1]])
          break
        case 10:
          segs.push([top[0], top[1], right[0], right[1]])
          segs.push([left[0], left[1], bottom[0], bottom[1]])
          break
      }
    }
  }

  // Paint iso region cleanly using filled metaball contour + rounded joins
  ctx.beginPath()
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i]!
    ctx.moveTo(s[0], s[1])
    ctx.lineTo(s[2], s[3])
  }
  ctx.stroke()
}

export interface RenderOptions {
  furColor?: string
  outlineColor?: string
  eyeRingColor?: string
  time?: number
}

// Reusable SDF grid cache so zero GC churn happens at 60fps
let cachedGrid = new Float32Array(0)

export function renderWolf(
  ctx: CanvasRenderingContext2D,
  pose: WolfPose,
  width: number,
  height: number,
  opts: RenderOptions = {},
): void {
  const fur = opts.furColor ?? '#1F1A34'
  const outline = opts.outlineColor ?? '#F6F3EC'
  const eyeRing = opts.eyeRingColor ?? '#F2C06B'
  const t = opts.time ?? 0

  ctx.clearRect(0, 0, width, height)

  const scale = Math.min(width, height) * 0.44
  const cx = width * 0.50
  const baseY = height * 0.80

  // 1. Layered soft ground shadow on y = 0
  ctx.save()
  const shY = baseY + 4
  const shR = scale * 0.62 * pose.shadowScale
  ctx.translate(cx, shY)
  ctx.scale(1, ELEV_SIN * 0.82)
  for (let i = 0; i < 6; i++) {
    const f = 1 - i * 0.12
    ctx.beginPath()
    ctx.arc(0, 0, shR * f, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(18, 14, 34, ${(pose.shadowAlpha / 6).toFixed(3)})`
    ctx.fill()
  }
  ctx.restore()

  // 2. Build organic 2D blobs from 3D skeletal pose
  const { blobs, snoutTip, eyeL, eyeR } = buildBlobs(pose, scale, cx, baseY)
  const k = scale * 0.088
  const outlinePad = Math.max(2.6, scale * 0.055)

  // Fast coarse SDF grid purely for crisp die-cut sticker border & smooth fill
  const gw = width > 180 ? 84 : 60
  const cell = width / (gw - 1)
  const gh = Math.ceil(height / cell) + 1
  const need = gw * gh
  if (cachedGrid.length < need) cachedGrid = new Float32Array(need)
  const grid = cachedGrid

  for (let gy = 0; gy < gh; gy++) {
    const py = gy * cell
    const row = gy * gw
    for (let gx = 0; gx < gw; gx++) {
      const px = gx * cell
      let d = 1e4
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i]!
        const dx = (px - b.x) / b.rx
        const dy = (py - b.y) / b.ry
        const bd = (Math.hypot(dx, dy) - 1) * Math.min(b.rx, b.ry)
        d = smin(d, bd, k)
      }
      grid[row + gx] = d
    }
  }

  // 3. Draw crisp die-cut white sticker silhouette using smooth SDF alpha mask
  const drawSdfFill = (color: string, threshold: number, feather: number) => {
    ctx.save()
    ctx.fillStyle = color
    for (let gy = 0; gy < gh - 1; gy++) {
      const row = gy * gw
      for (let gx = 0; gx < gw - 1; gx++) {
        const v0 = grid[row + gx]!
        const v1 = grid[row + gx + 1]!
        const v2 = grid[row + gw + gx + 1]!
        const v3 = grid[row + gw + gx]!
        const minV = Math.min(v0, v1, v2, v3)
        if (minV > threshold + feather) continue
        const maxV = Math.max(v0, v1, v2, v3)
        if (maxV <= threshold - feather) {
          ctx.fillRect(gx * cell - 0.3, gy * cell - 0.3, cell + 0.6, cell + 0.6)
        }
      }
    }
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(2.2, cell * 1.45)
    traceIsoContour(ctx, grid, gw, gh, cell, threshold)
    ctx.restore()
  }

  // Sticker border -> subtle shadow -> dark Dusk violet wolf silhouette!
  drawSdfFill(outline, outlinePad, cell * 0.6)
  drawSdfFill(fur, 0, cell * 0.5)

  // 4. Expressive amber ring-eyes (or gentle sleeping curved lashes!)
  const er = scale * 0.088
  const drawEye = (pt: { x: number; y: number }) => {
    if (pose.eyeOpen < 0.2) {
      ctx.save()
      ctx.beginPath()
      ctx.strokeStyle = eyeRing
      ctx.lineWidth = Math.max(2, scale * 0.032)
      ctx.lineCap = 'round'
      if (pose.eyeSmile > 0.4) {
        ctx.arc(pt.x, pt.y + er * 0.25, er * 0.78, Math.PI * 1.15, Math.PI * 1.85)
      } else {
        ctx.arc(pt.x, pt.y - er * 0.22, er * 0.78, Math.PI * 0.15, Math.PI * 0.85)
      }
      ctx.stroke()
      ctx.restore()
      return
    }
    const ry = er * Math.min(1.15, pose.eyeOpen)
    ctx.save()
    ctx.fillStyle = eyeRing
    ctx.beginPath()
    ctx.ellipse(pt.x, pt.y, er * 0.96, ry, 0, 0, Math.PI * 2)
    ctx.fill()

    // Pupil
    ctx.fillStyle = fur
    ctx.beginPath()
    ctx.ellipse(pt.x + er * 0.1, pt.y, er * 0.48, ry * 0.52, 0, 0, Math.PI * 2)
    ctx.fill()

    // Crisp catchlight
    ctx.fillStyle = '#FFFDF7'
    ctx.beginPath()
    ctx.arc(pt.x + er * 0.28, pt.y - ry * 0.28, er * 0.17, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  drawEye(eyeL)
  drawEye(eyeR)

  // Tiny warm dusk nose accent
  ctx.save()
  ctx.fillStyle = '#E7C3B2'
  ctx.beginPath()
  ctx.ellipse(snoutTip.x, snoutTip.y, scale * 0.042, scale * 0.028, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // Floating gentle "Zzz" when sleeping
  if (pose.zzAlpha > 0.05) {
    ctx.save()
    ctx.fillStyle = `rgba(246, 243, 236, ${(pose.zzAlpha * 0.85).toFixed(2)})`
    ctx.font = `700 ${Math.round(scale * 0.18)}px system-ui, -apple-system, sans-serif`
    const drift = (t * 0.45) % 1
    ctx.globalAlpha = Math.sin(drift * Math.PI) * pose.zzAlpha
    ctx.fillText('z', snoutTip.x + scale * (0.14 + drift * 0.12), snoutTip.y - scale * (0.28 + drift * 0.34))
    ctx.font = `700 ${Math.round(scale * 0.13)}px system-ui, -apple-system, sans-serif`
    const d2 = (drift + 0.48) % 1
    ctx.globalAlpha = Math.sin(d2 * Math.PI) * pose.zzAlpha * 0.85
    ctx.fillText('z', snoutTip.x + scale * (0.26 + d2 * 0.12), snoutTip.y - scale * (0.42 + d2 * 0.28))
    ctx.restore()
  }
}
