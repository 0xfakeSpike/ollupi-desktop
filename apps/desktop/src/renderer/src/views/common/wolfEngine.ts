// Upgraded clean-room real-time 2.5D procedural Dusk Wolf engine for Ollupi.
// Uses:
//   1. 3D skeletal rig with true 2-bone IK legs & 12-segment ground-clamped tail
//   2. 22° orthographic projection -> ~110 2D ellipsoids -> smooth-min SDF grid
//   3. Stitched closed-loop Marching Squares + Laplacian smoothing + quadratic
//      Bézier contour rendering (silky-smooth die-cut sticker & silhouette)
//   4. Depth-aware internal twilight rim highlights (#4E4670)
//   5. True 3D eye foreshortening & rear-eye occlusion along head yaw/pitch

export type WolfState = 'sleep' | 'stretch' | 'wake' | 'sit' | 'trot' | 'alert' | 'happy' | 'turn'

interface Vec3 {
  x: number
  y: number
  z: number
}

interface Pt2 {
  x: number
  y: number
}

interface Blob2D {
  x: number
  y: number
  rx: number
  ry: number
  depth: number
  part: 'body' | 'ear' | 'tail' | 'leg' | 'head'
}

interface WolfPose {
  pelvis: Vec3
  chest: Vec3
  head: Vec3
  headYaw: number
  headPitch: number
  earPerk: number
  pawFL: Vec3
  pawFR: Vec3
  pawBL: Vec3
  pawBR: Vec3
  tailLift: number
  tailCurl: number
  tailWag: number
  eyeOpen: number
  eyeSmile: number
  zzAlpha: number
  shadowScale: number
  shadowAlpha: number
}

const ELEV_SIN = Math.sin((22 * Math.PI) / 180)
const ELEV_COS = Math.cos((22 * Math.PI) / 180)

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const lerpV = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  z: lerp(a.z, b.z, t),
})
const smoothstep = (t: number) => {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/** True 2-bone IK solver in the sagittal (x, y) plane.
 *  bendDir: +1 bends joint backward (hind knee), -1 bends forward/elbow. */
function solve2BoneIK(hip: Vec3, paw: Vec3, L1: number, L2: number, bendDir: number): Vec3 {
  const dx = paw.x - hip.x
  const dy = paw.y - hip.y
  const rawDist = Math.hypot(dx, dy)
  const minDist = Math.abs(L1 - L2) + 0.02
  const maxDist = L1 + L2 - 0.015
  const d = Math.max(minDist, Math.min(maxDist, rawDist))
  const baseAngle = Math.atan2(dy, dx)
  const cosA = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)
  const angle = Math.acos(Math.max(-1, Math.min(1, cosA)))
  const jointAngle = baseAngle + bendDir * angle
  return {
    x: hip.x + Math.cos(jointAngle) * L1,
    y: hip.y + Math.sin(jointAngle) * L1,
    z: lerp(hip.z, paw.z, 0.5),
  }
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
  }
}

export function evaluateWolfPose(state: WolfState, time: number, gazeX: number, gazeY: number): WolfPose {
  const breath = Math.sin(time * 2.2) * 0.022
  switch (state) {
    case 'sleep': {
      const sb = Math.sin(time * 1.45) * 0.028
      return {
        pelvis: { x: -0.42, y: 0.25 + sb * 0.6, z: 0 },
        chest: { x: 0.14, y: 0.23 + sb, z: 0.04 },
        head: { x: 0.42, y: 0.28 + sb * 0.4, z: 0.26 },
        headYaw: 0.62,
        headPitch: -0.24,
        earPerk: 0.18,
        pawFL: { x: 0.54, y: 0.06, z: 0.28 },
        pawFR: { x: 0.36, y: 0.06, z: -0.06 },
        pawBL: { x: -0.58, y: 0.07, z: 0.24 },
        pawBR: { x: -0.48, y: 0.07, z: -0.22 },
        tailLift: -0.14,
        tailCurl: 1.62,
        tailWag: Math.sin(time * 0.9) * 0.035,
        eyeOpen: 0,
        eyeSmile: 0.7,
        zzAlpha: 1,
        shadowScale: 1.24,
        shadowAlpha: 0.24,
      }
    }
    case 'stretch': {
      const s = Math.sin(time * 1.9) * 0.026
      return {
        pelvis: { x: -0.46, y: 0.68 + s, z: 0 },
        chest: { x: 0.22, y: 0.24 - s * 0.4, z: 0 },
        head: { x: 0.58, y: 0.46 + s * 0.4, z: 0.06 },
        headYaw: 0.2 + gazeX * 0.25,
        headPitch: 0.24 + gazeY * 0.12,
        earPerk: 0.85,
        pawFL: { x: 0.86, y: 0.05, z: 0.18 },
        pawFR: { x: 0.82, y: 0.05, z: -0.18 },
        pawBL: { x: -0.56, y: 0.05, z: 0.18 },
        pawBR: { x: -0.58, y: 0.05, z: -0.18 },
        tailLift: 1.22,
        tailCurl: 0.34,
        tailWag: Math.sin(time * 4.2) * 0.12,
        eyeOpen: 0.7,
        eyeSmile: 0.38,
        zzAlpha: 0,
        shadowScale: 1.32,
        shadowAlpha: 0.2,
      }
    }
    case 'wake': {
      const w = Math.sin(time * 3.0) * 0.018
      return {
        pelvis: { x: -0.32, y: 0.42 + w, z: 0 },
        chest: { x: 0.10, y: 0.64 + w, z: 0 },
        head: { x: 0.28, y: 0.98 + w, z: 0.05 },
        headYaw: 0.24 + gazeX * 0.4,
        headPitch: 0.08 + gazeY * 0.2,
        earPerk: 1.0,
        pawFL: { x: 0.34, y: 0.05, z: 0.16 },
        pawFR: { x: 0.28, y: 0.05, z: -0.16 },
        pawBL: { x: -0.46, y: 0.05, z: 0.2 },
        pawBR: { x: -0.48, y: 0.05, z: -0.2 },
        tailLift: 0.9,
        tailCurl: 0.56,
        tailWag: Math.sin(time * 5.0) * 0.14,
        eyeOpen: 1.05,
        eyeSmile: 0,
        zzAlpha: 0,
        shadowScale: 1.02,
        shadowAlpha: 0.23,
      }
    }
    case 'trot': {
      const p = time * 8.6
      const bob = Math.abs(Math.sin(p)) * 0.085
      const f1 = Math.sin(p)
      const f2 = Math.sin(p + Math.PI)
      return {
        pelvis: { x: -0.44, y: 0.56 + bob, z: 0 },
        chest: { x: 0.24, y: 0.60 + bob * 0.9, z: 0 },
        head: { x: 0.56, y: 0.92 + bob * 0.8, z: gazeX * 0.06 },
        headYaw: 0.14 + gazeX * 0.25,
        headPitch: 0.05 + Math.sin(p) * 0.045,
        earPerk: 1.0,
        pawFL: { x: 0.32 + f1 * 0.29, y: Math.max(0.05, f1 * 0.19 + 0.05), z: 0.17 },
        pawFR: { x: 0.28 + f2 * 0.29, y: Math.max(0.05, f2 * 0.19 + 0.05), z: -0.17 },
        pawBL: { x: -0.46 + f2 * 0.27, y: Math.max(0.05, f2 * 0.19 + 0.05), z: 0.17 },
        pawBR: { x: -0.46 + f1 * 0.27, y: Math.max(0.05, f1 * 0.19 + 0.05), z: -0.17 },
        tailLift: 0.95 + Math.sin(p) * 0.12,
        tailCurl: 0.38,
        tailWag: Math.sin(p * 0.5) * 0.24,
        eyeOpen: 1,
        eyeSmile: 0,
        zzAlpha: 0,
        shadowScale: 1.12 - bob * 0.6,
        shadowAlpha: 0.2,
      }
    }
    case 'alert': {
      const tap = Math.sin(time * 5.6) * 0.036
      return {
        pelvis: { x: -0.22, y: 0.34, z: 0 },
        chest: { x: 0.08, y: 0.78 + tap * 0.4, z: 0.02 },
        head: { x: 0.16, y: 1.20 + tap * 0.4, z: 0.07 },
        headYaw: 0.42 + gazeX * 0.35,
        headPitch: 0.12 + gazeY * 0.18,
        earPerk: 1.28,
        pawFL: { x: 0.46, y: 0.48 + Math.sin(time * 6.5) * 0.1, z: 0.25 },
        pawFR: { x: 0.24, y: 0.05, z: -0.15 },
        pawBL: { x: -0.34, y: 0.05, z: 0.22 },
        pawBR: { x: -0.36, y: 0.05, z: -0.2 },
        tailLift: 1.15,
        tailCurl: 0.5,
        tailWag: Math.sin(time * 7.2) * 0.26,
        eyeOpen: 1.18,
        eyeSmile: 0,
        zzAlpha: 0,
        shadowScale: 0.96,
        shadowAlpha: 0.24,
      }
    }
    case 'happy': {
      const hop = Math.abs(Math.sin(time * 7.4)) * 0.085
      return {
        pelvis: { x: -0.24, y: 0.33 + hop, z: 0 },
        chest: { x: 0.06, y: 0.75 + hop, z: 0 },
        head: { x: 0.18, y: 1.16 + hop * 1.1, z: 0.08 },
        headYaw: 0.3 + Math.sin(time * 4.4) * 0.18,
        headPitch: 0.1 + Math.sin(time * 7.4) * 0.05,
        earPerk: 1.12,
        pawFL: { x: 0.28, y: 0.05 + hop * 0.6, z: 0.16 },
        pawFR: { x: 0.24, y: 0.05 + hop * 0.6, z: -0.16 },
        pawBL: { x: -0.36, y: 0.05, z: 0.22 },
        pawBR: { x: -0.38, y: 0.05, z: -0.22 },
        tailLift: 1.28,
        tailCurl: 0.44,
        tailWag: Math.sin(time * 13.5) * 0.44,
        eyeOpen: 0,
        eyeSmile: 1,
        zzAlpha: 0,
        shadowScale: 0.98 - hop * 0.5,
        shadowAlpha: 0.22,
      }
    }
    case 'sit':
    default: {
      const blinkPhase = time % 3.6
      const blink = blinkPhase > 3.43 && blinkPhase < 3.55 ? 0 : 1
      return {
        pelvis: { x: -0.26, y: 0.31, z: 0 },
        chest: { x: 0.04, y: 0.72 + breath, z: 0.02 },
        head: { x: 0.15 + gazeX * 0.05, y: 1.13 + breath * 1.1 + gazeY * 0.03, z: 0.06 },
        headYaw: 0.32 + gazeX * 0.55,
        headPitch: -0.02 + gazeY * 0.24,
        earPerk: 1.0,
        pawFL: { x: 0.26, y: 0.05, z: 0.16 },
        pawFR: { x: 0.22, y: 0.05, z: -0.16 },
        pawBL: { x: -0.38, y: 0.05, z: 0.22 },
        pawBR: { x: -0.40, y: 0.05, z: -0.22 },
        tailLift: 0.9,
        tailCurl: 0.66,
        tailWag: Math.sin(time * 2.1) * 0.13,
        eyeOpen: blink,
        eyeSmile: 0,
        zzAlpha: 0,
        shadowScale: 1.0,
        shadowAlpha: 0.24,
      }
    }
  }
}

export class WolfAnimator {
  private from: WolfPose
  private current: WolfPose
  private state: WolfState
  private blendStart = 0
  private blendDur = 0.22
  private time = 0

  constructor(initial: WolfState = 'sit') {
    this.state = initial
    this.current = evaluateWolfPose(initial, 0, 0, 0)
    this.from = this.current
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
      this.current = poseLerp(this.from, target, smoothstep(elapsed / this.blendDur))
    } else {
      this.current = target
    }
    return this.current
  }

  getTime(): number {
    return this.time
  }
}

function project(p: Vec3, scale: number, cx: number, baseY: number, bodyYaw = 0): { x: number; y: number; depth: number } {
  const sy = Math.sin(bodyYaw)
  const cy = Math.cos(bodyYaw)
  const rx = p.x * cy - p.z * sy
  const rz = p.x * sy + p.z * cy
  return {
    x: cx + (rx * 0.94 + rz * 0.22) * scale,
    y: baseY - (p.y * ELEV_COS - rz * ELEV_SIN * 0.36) * scale,
    depth: rz,
  }
}

function pushSegment(
  blobs: Blob2D[],
  a: Vec3,
  b: Vec3,
  rA: number,
  rB: number,
  steps: number,
  part: Blob2D['part'],
  scale: number,
  cx: number,
  baseY: number,
  bodyYaw: number,
): void {
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const p = lerpV(a, b, t)
    const pr = project(p, scale, cx, baseY, bodyYaw)
    const r = lerp(rA, rB, t) * scale
    blobs.push({ x: pr.x, y: pr.y, rx: r, ry: r * 0.96, depth: pr.depth, part })
  }
}

function buildBlobs(pose: WolfPose, scale: number, cx: number, baseY: number, bodyYaw: number): {
  blobs: Blob2D[]
  snoutTip: { x: number; y: number }
  eyeL: { x: number; y: number; facing: number }
  eyeR: { x: number; y: number; facing: number }
  rimArcs: Pt2[][]
} {
  const blobs: Blob2D[] = []
  const push = (p: Vec3, rx: number, ry: number, part: Blob2D['part']) => {
    const pr = project(p, scale, cx, baseY, bodyYaw)
    blobs.push({ x: pr.x, y: pr.y, rx: rx * scale, ry: ry * scale, depth: pr.depth, part })
  }

  // Spine & torso
  push(pose.pelvis, 0.31, 0.27, 'body')
  push(lerpV(pose.pelvis, pose.chest, 0.35), 0.29, 0.26, 'body')
  push(lerpV(pose.pelvis, pose.chest, 0.70), 0.28, 0.26, 'body')
  push(pose.chest, 0.30, 0.28, 'body')
  push(lerpV(pose.chest, pose.head, 0.45), 0.21, 0.22, 'body')
  push(lerpV(pose.chest, pose.head, 0.75), 0.19, 0.20, 'body')

  // True 2-bone IK limbs!
  const hipFL: Vec3 = { x: pose.chest.x + 0.08, y: pose.chest.y - 0.12, z: 0.17 }
  const hipFR: Vec3 = { x: pose.chest.x + 0.06, y: pose.chest.y - 0.12, z: -0.17 }
  const hipBL: Vec3 = { x: pose.pelvis.x - 0.06, y: pose.pelvis.y - 0.08, z: 0.18 }
  const hipBR: Vec3 = { x: pose.pelvis.x - 0.08, y: pose.pelvis.y - 0.08, z: -0.18 }

  const elbowFL = solve2BoneIK(hipFL, pose.pawFL, 0.31, 0.31, -1)
  const elbowFR = solve2BoneIK(hipFR, pose.pawFR, 0.31, 0.31, -1)
  const kneeBL = solve2BoneIK(hipBL, pose.pawBL, 0.28, 0.28, 1)
  const kneeBR = solve2BoneIK(hipBR, pose.pawBR, 0.28, 0.28, 1)

  pushSegment(blobs, hipFR, elbowFR, 0.115, 0.092, 3, 'leg', scale, cx, baseY, bodyYaw)
  pushSegment(blobs, elbowFR, pose.pawFR, 0.092, 0.08, 3, 'leg', scale, cx, baseY, bodyYaw)
  pushSegment(blobs, hipBR, kneeBR, 0.145, 0.095, 3, 'leg', scale, cx, baseY, bodyYaw)
  pushSegment(blobs, kneeBR, pose.pawBR, 0.095, 0.08, 3, 'leg', scale, cx, baseY, bodyYaw)
  pushSegment(blobs, hipFL, elbowFL, 0.12, 0.095, 3, 'leg', scale, cx, baseY, bodyYaw)
  pushSegment(blobs, elbowFL, pose.pawFL, 0.095, 0.084, 3, 'leg', scale, cx, baseY, bodyYaw)
  pushSegment(blobs, hipBL, kneeBL, 0.15, 0.098, 3, 'leg', scale, cx, baseY, bodyYaw)
  pushSegment(blobs, kneeBL, pose.pawBL, 0.098, 0.082, 3, 'leg', scale, cx, baseY, bodyYaw)

  // Plush 12-segment ground-clamped wolf tail
  const tailPts: Pt2[] = []
  const segs = 12
  for (let i = 1; i <= segs; i++) {
    const t = i / segs
    const curl = t * pose.tailCurl * 1.48
    const tx = pose.pelvis.x - 0.23 - Math.sin(curl) * (0.50 * t) + (pose.tailCurl > 1.2 ? t * 0.56 : 0)
    const ty = Math.max(0.09, pose.pelvis.y + pose.tailLift * t * 0.64 - t * t * 0.18)
    const tz = Math.sin(t * 2.4) * pose.tailWag * 0.48 + (pose.tailCurl > 1.2 ? t * 0.36 : 0)
    const r = 0.095 + Math.sin(t * Math.PI) * 0.082
    const pr = project({ x: tx, y: ty, z: tz }, scale, cx, baseY, bodyYaw)
    blobs.push({ x: pr.x, y: pr.y, rx: r * scale, ry: r * 0.95 * scale, depth: pr.depth, part: 'tail' })
    if (i >= 3 && i <= 10) tailPts.push({ x: pr.x, y: pr.y - r * 0.4 * scale })
  }

  // Head + soft wolf cheeks
  push(pose.head, 0.285, 0.26, 'head')
  const sy = Math.sin(pose.headYaw)
  const cy = Math.cos(pose.headYaw)
  push({ x: pose.head.x - sy * 0.16, y: pose.head.y - 0.05, z: pose.head.z + cy * 0.16 }, 0.15, 0.13, 'head')
  push({ x: pose.head.x + sy * 0.16, y: pose.head.y - 0.05, z: pose.head.z - cy * 0.16 }, 0.15, 0.13, 'head')

  // Distinct tapered wolf snout
  const snoutBase: Vec3 = {
    x: pose.head.x + cy * 0.21,
    y: pose.head.y - 0.05 + pose.headPitch * 0.16,
    z: pose.head.z + sy * 0.19,
  }
  const snoutEnd: Vec3 = {
    x: pose.head.x + cy * 0.38,
    y: pose.head.y - 0.07 + pose.headPitch * 0.24,
    z: pose.head.z + sy * 0.36,
  }
  pushSegment(blobs, snoutBase, snoutEnd, 0.14, 0.076, 3, 'head', scale, cx, baseY, bodyYaw)

  // Tall sharp pointed wolf ears
  const earH = 0.31 + pose.earPerk * 0.10
  for (const side of [-1, 1]) {
    const earBase: Vec3 = {
      x: pose.head.x - cy * 0.04 - sy * side * 0.16,
      y: pose.head.y + 0.17,
      z: pose.head.z - sy * 0.04 + cy * side * 0.16,
    }
    const earTip: Vec3 = {
      x: earBase.x - cy * 0.04,
      y: earBase.y + earH,
      z: earBase.z + cy * side * 0.04,
    }
    pushSegment(blobs, earBase, earTip, 0.11, 0.036, 4, 'ear', scale, cx, baseY, bodyYaw)
  }

  // Rim highlight arcs for subtle 2.5D volume (back ridge + plush tail crest)
  const backArc: Pt2[] = []
  for (let i = 0; i <= 5; i++) {
    const t = i / 5
    const bp = lerpV(pose.pelvis, pose.chest, t)
    const pr = project({ x: bp.x - 0.06, y: bp.y + 0.24, z: bp.z + 0.08 }, scale, cx, baseY, bodyYaw)
    backArc.push({ x: pr.x, y: pr.y })
  }
  const rimArcs: Pt2[][] = [backArc, tailPts]

  // True 3D eye foreshortening & rear-eye occlusion along headYaw + bodyYaw!
  const eyeFwd = 0.21
  const eyeSep = 0.14
  const totalYaw = pose.headYaw + bodyYaw
  const tsy = Math.sin(totalYaw)
  const tcy = Math.cos(totalYaw)
  const eyeNrmL = { x: tcy * 0.72 - tsy * 0.69, z: tsy * 0.72 + tcy * 0.69 }
  const eyeNrmR = { x: tcy * 0.72 + tsy * 0.69, z: tsy * 0.72 - tcy * 0.69 }
  const camX = 0.26
  const camZ = 0.96
  const faceL = eyeNrmL.x * camX + eyeNrmL.z * camZ
  const faceR = eyeNrmR.x * camX + eyeNrmR.z * camZ

  const eyeL3: Vec3 = {
    x: pose.head.x + cy * eyeFwd - sy * eyeSep,
    y: pose.head.y + 0.055 + pose.headPitch * 0.15,
    z: pose.head.z + sy * eyeFwd + cy * eyeSep,
  }
  const eyeR3: Vec3 = {
    x: pose.head.x + cy * eyeFwd + sy * eyeSep,
    y: pose.head.y + 0.055 + pose.headPitch * 0.15,
    z: pose.head.z + sy * eyeFwd - cy * eyeSep,
  }
  const pL = project(eyeL3, scale, cx, baseY, bodyYaw)
  const pR = project(eyeR3, scale, cx, baseY, bodyYaw)
  return {
    blobs,
    snoutTip: project(snoutEnd, scale, cx, baseY, bodyYaw),
    eyeL: { x: pL.x, y: pL.y, facing: faceL },
    eyeR: { x: pR.x, y: pR.y, facing: faceR },
    rimArcs,
  }
}

/** Extracts Marching Squares segments, stitches them into closed loops,
 *  applies Laplacian smoothing passes, and strokes/fills smooth quadratic
 *  Bézier curves! */
function extractSmoothLoops(
  grid: Float32Array,
  gw: number,
  gh: number,
  cell: number,
  iso: number,
  smoothPasses: number,
): Pt2[][] {
  const edges: [Pt2, Pt2][] = []
  const interp = (a: number, b: number) => {
    const d = b - a
    if (Math.abs(d) < 1e-5) return 0.5
    return Math.max(0, Math.min(1, (iso - a) / d))
  }
  for (let gy = 0; gy < gh - 1; gy++) {
    const row = gy * gw
    for (let gx = 0; gx < gw - 1; gx++) {
      const v0 = grid[row + gx]!
      const v1 = grid[row + gx + 1]!
      const v2 = grid[row + gw + gx + 1]!
      const v3 = grid[row + gw + gx]!
      const mask = (v0 < iso ? 8 : 0) | (v1 < iso ? 4 : 0) | (v2 < iso ? 2 : 0) | (v3 < iso ? 1 : 0)
      if (mask === 0 || mask === 15) continue

      const x = gx * cell
      const y = gy * cell
      const top: Pt2 = { x: x + interp(v0, v1) * cell, y }
      const right: Pt2 = { x: x + cell, y: y + interp(v1, v2) * cell }
      const bottom: Pt2 = { x: x + interp(v3, v2) * cell, y: y + cell }
      const left: Pt2 = { x, y: y + interp(v0, v3) * cell }

      switch (mask) {
        case 1:
        case 14:
          edges.push([left, bottom])
          break
        case 2:
        case 13:
          edges.push([bottom, right])
          break
        case 3:
        case 12:
          edges.push([left, right])
          break
        case 4:
        case 11:
          edges.push([top, right])
          break
        case 5:
          edges.push([left, top], [bottom, right])
          break
        case 6:
        case 9:
          edges.push([top, bottom])
          break
        case 7:
        case 8:
          edges.push([left, top])
          break
        case 10:
          edges.push([top, right], [left, bottom])
          break
      }
    }
  }

  // Stitch into continuous polylines by spatial hash quantization
  const key = (p: Pt2) => `${Math.round(p.x * 4)},${Math.round(p.y * 4)}`
  const adj = new Map<string, number[]>()
  for (let i = 0; i < edges.length; i++) {
    for (const p of edges[i]!) {
      const k = key(p)
      const list = adj.get(k)
      if (list) list.push(i)
      else adj.set(k, [i])
    }
  }

  const used = new Uint8Array(edges.length)
  const loops: Pt2[][] = []
  for (let i = 0; i < edges.length; i++) {
    if (used[i]) continue
    used[i] = 1
    const [a, b] = edges[i]!
    const poly: Pt2[] = [a, b]
    let cur = b
    let curKey = key(cur)
    while (true) {
      const cands = adj.get(curKey)
      let nextIdx = -1
      if (cands) {
        for (const idx of cands) {
          if (!used[idx]) {
            nextIdx = idx
            break
          }
        }
      }
      if (nextIdx === -1) break
      used[nextIdx] = 1
      const [e0, e1] = edges[nextIdx]!
      cur = key(e0) === curKey ? e1 : e0
      curKey = key(cur)
      poly.push(cur)
    }
    if (poly.length >= 6) {
      // Laplacian smoothing passes for ultra-clean organic curves
      let pts = poly
      for (let pass = 0; pass < smoothPasses; pass++) {
        const next: Pt2[] = new Array(pts.length)
        const n = pts.length
        for (let j = 0; j < n; j++) {
          const prev = pts[(j - 1 + n) % n]!
          const self = pts[j]!
          const succ = pts[(j + 1) % n]!
          next[j] = {
            x: self.x * 0.5 + (prev.x + succ.x) * 0.25,
            y: self.y * 0.5 + (prev.y + succ.y) * 0.25,
          }
        }
        pts = next
      }
      loops.push(pts)
    }
  }
  return loops
}

function drawSmoothLoops(ctx: CanvasRenderingContext2D, loops: Pt2[][], fill: string): void {
  if (!loops.length) return
  ctx.save()
  ctx.beginPath()
  for (const pts of loops) {
    const n = pts.length
    const p0 = pts[0]!
    const pLast = pts[n - 1]!
    ctx.moveTo((pLast.x + p0.x) * 0.5, (pLast.y + p0.y) * 0.5)
    for (let i = 0; i < n; i++) {
      const c = pts[i]!
      const next = pts[(i + 1) % n]!
      ctx.quadraticCurveTo(c.x, c.y, (c.x + next.x) * 0.5, (c.y + next.y) * 0.5)
    }
    ctx.closePath()
  }
  ctx.fillStyle = fill
  ctx.fill('evenodd')
  ctx.restore()
}

export interface RenderOptions {
  furColor?: string
  outlineColor?: string
  rimColor?: string
  eyeRingColor?: string
  time?: number
  /** Full 3D body turntable yaw in radians (0 = side profile facing right,
   *  PI/2 = facing viewer, PI = facing left, 3*PI/2 = rear view). */
  bodyYaw?: number
}

let cachedGrid = new Float32Array(0)

export function renderWolf(
  ctx: CanvasRenderingContext2D,
  pose: WolfPose,
  width: number,
  height: number,
  opts: RenderOptions = {},
): void {
  const fur = opts.furColor ?? '#1B172C'
  const outline = opts.outlineColor ?? '#F6F3EC'
  const rim = opts.rimColor ?? '#4E4670'
  const eyeRing = opts.eyeRingColor ?? '#F2C06B'
  const t = opts.time ?? 0

  ctx.clearRect(0, 0, width, height)

  const scale = Math.min(width, height) * 0.43
  const cx = width * 0.50
  const baseY = height * 0.80

  // 1. Soft layered ground shadow
  ctx.save()
  ctx.translate(cx, baseY + 5)
  ctx.scale(1, ELEV_SIN * 0.8)
  const shR = scale * 0.64 * pose.shadowScale
  for (let i = 0; i < 8; i++) {
    const f = 1 - i * 0.105
    ctx.beginPath()
    ctx.arc(0, 0, shR * f, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(14, 11, 26, ${(pose.shadowAlpha / 8).toFixed(3)})`
    ctx.fill()
  }
  ctx.restore()

  // 2. Build 2.5D blobs + IK limbs + rim highlight arcs
  const bodyYaw = opts.bodyYaw ?? 0
  const { blobs, snoutTip, eyeL, eyeR, rimArcs } = buildBlobs(pose, scale, cx, baseY, bodyYaw)
  const k = scale * 0.084
  const outlinePad = Math.max(2.6, scale * 0.056)

  // High-precision SDF grid for buttery smooth contours
  const gw = width > 180 ? 104 : 68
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

  // 3. Stitched closed-loop Marching Squares + Laplacian Bézier smoothing!
  const outerLoops = extractSmoothLoops(grid, gw, gh, cell, outlinePad, 5)
  const innerLoops = extractSmoothLoops(grid, gw, gh, cell, 0, 2)

  // Soft sticker drop shadow -> crisp cream sticker border -> Dusk wolf silhouette
  ctx.save()
  ctx.shadowColor = 'rgba(14, 10, 28, 0.24)'
  ctx.shadowBlur = Math.max(6, scale * 0.1)
  ctx.shadowOffsetY = Math.max(2, scale * 0.03)
  drawSmoothLoops(ctx, outerLoops, outline)
  ctx.restore()

  drawSmoothLoops(ctx, innerLoops, fur)

  // 4. Subtle internal twilight rim highlights for real 3D volume
  ctx.save()
  ctx.strokeStyle = rim
  ctx.lineWidth = Math.max(1.5, scale * 0.028)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.globalAlpha = 0.55
  for (const arc of rimArcs) {
    if (arc.length < 2) continue
    ctx.beginPath()
    ctx.moveTo(arc[0]!.x, arc[0]!.y)
    for (let i = 1; i < arc.length - 1; i++) {
      const c = arc[i]!
      const n = arc[i + 1]!
      ctx.quadraticCurveTo(c.x, c.y, (c.x + n.x) * 0.5, (c.y + n.y) * 0.5)
    }
    const last = arc[arc.length - 1]!
    ctx.lineTo(last.x, last.y)
    ctx.stroke()
  }
  ctx.restore()

  // 5. True 3D foreshortened amber ring-eyes with rear-eye occlusion
  const er = scale * 0.09
  const drawEye = (pt: { x: number; y: number; facing: number }) => {
    if (pt.facing < 0.08) return // Naturally occluded behind cheek/snout!
    const squish = Math.max(0.32, Math.min(1, pt.facing * 1.15))
    const rx = er * squish
    if (pose.eyeOpen < 0.2) {
      ctx.save()
      ctx.beginPath()
      ctx.strokeStyle = eyeRing
      ctx.lineWidth = Math.max(1.8, scale * 0.032)
      ctx.lineCap = 'round'
      if (pose.eyeSmile > 0.4) {
        ctx.arc(pt.x, pt.y + er * 0.24, rx * 0.85, Math.PI * 1.15, Math.PI * 1.85)
      } else {
        ctx.arc(pt.x, pt.y - er * 0.2, rx * 0.85, Math.PI * 0.15, Math.PI * 0.85)
      }
      ctx.stroke()
      ctx.restore()
      return
    }
    const ry = er * Math.min(1.14, pose.eyeOpen)
    ctx.save()
    ctx.fillStyle = eyeRing
    ctx.beginPath()
    ctx.ellipse(pt.x, pt.y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = fur
    ctx.beginPath()
    ctx.ellipse(pt.x + rx * 0.08, pt.y, rx * 0.48, ry * 0.52, 0, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#FFFDF7'
    ctx.beginPath()
    ctx.arc(pt.x + rx * 0.28, pt.y - ry * 0.28, Math.max(1, er * 0.17 * squish), 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  drawEye(eyeL)
  drawEye(eyeR)

  // Tiny warm peach-gold nose tip
  ctx.save()
  ctx.fillStyle = '#E7C3B2'
  ctx.beginPath()
  ctx.ellipse(snoutTip.x, snoutTip.y, scale * 0.044, scale * 0.029, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // Floating gentle "z z" when sleeping
  if (pose.zzAlpha > 0.05) {
    ctx.save()
    ctx.fillStyle = outline
    const d1 = (t * 0.42) % 1
    ctx.globalAlpha = Math.sin(d1 * Math.PI) * pose.zzAlpha * 0.9
    ctx.font = `700 ${Math.round(scale * 0.18)}px system-ui, -apple-system, sans-serif`
    ctx.fillText('z', snoutTip.x + scale * (0.14 + d1 * 0.12), snoutTip.y - scale * (0.28 + d1 * 0.34))
    const d2 = (d1 + 0.48) % 1
    ctx.globalAlpha = Math.sin(d2 * Math.PI) * pose.zzAlpha * 0.78
    ctx.font = `700 ${Math.round(scale * 0.13)}px system-ui, -apple-system, sans-serif`
    ctx.fillText('z', snoutTip.x + scale * (0.26 + d2 * 0.12), snoutTip.y - scale * (0.42 + d2 * 0.28))
    ctx.restore()
  }
}
