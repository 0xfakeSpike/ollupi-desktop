// Lightweight, zero-dependency interactive skeletal Dusk Wolf rig.
// Separate articulated bones for torso breathing, head tilt, left/right ear
// twitching, blinking eyelids, cursor-tracking pupils, and an independent
// shoulder+wrist waving paw. Runs at 60fps via CSS transforms + a tiny
// pointer listener that stays completely idle when the mouse stops.

import { useEffect, useRef, useState } from 'react'

export interface InteractiveWolfRigProps {
  /** 'breakout' runs the full bottom-bezel entrance -> wave -> retreat sequence.
   *  'card' sits happily peeking over the welcome card and tracks the cursor. */
  mode: 'breakout' | 'card'
  className?: string
}

export function InteractiveWolfRig({ mode, className }: InteractiveWolfRigProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [gaze, setGaze] = useState({ x: 0, y: 0 })
  const [blinking, setBlinking] = useState(false)
  const [waving, setWaving] = useState(true)

  // Live cursor tracking: head & pupils follow the pointer smoothly.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    let targetX = 0
    let targetY = 0
    const onMove = (e: PointerEvent) => {
      const rect = svgRef.current?.getBoundingClientRect()
      if (!rect) return
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height * 0.48
      targetX = Math.max(-1, Math.min(1, (e.clientX - cx) / Math.max(220, rect.width * 1.4)))
      targetY = Math.max(-1, Math.min(1, (e.clientY - cy) / Math.max(180, rect.height * 1.3)))
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0
          setGaze({ x: targetX, y: targetY })
        })
      }
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  // Natural blinking loop (plus an expressive early blink on entrance).
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let closedTimer: ReturnType<typeof setTimeout> | undefined
    let nextTimer: ReturnType<typeof setTimeout> | undefined
    let cancelled = false

    const blink = (againIn?: number) => {
      if (cancelled) return
      setBlinking(true)
      closedTimer = setTimeout(() => {
        if (cancelled) return
        setBlinking(false)
        const wait = againIn ?? 2600 + Math.random() * 2400
        nextTimer = setTimeout(() => blink(), wait)
      }, 130)
    }

    nextTimer = setTimeout(() => blink(220), 820)
    return () => {
      cancelled = true
      if (closedTimer) clearTimeout(closedTimer)
      if (nextTimer) clearTimeout(nextTimer)
    }
  }, [])

  // In card mode, wave warmly on entrance then settle into calm breathing
  // (clicking or hovering the wolf triggers another cheerful wave!).
  useEffect(() => {
    if (mode !== 'card') return
    const timer = setTimeout(() => setWaving(false), 3200)
    return () => clearTimeout(timer)
  }, [mode])

  const px = gaze.x * 5.2
  const py = gaze.y * 3.8
  const headX = gaze.x * 4.5
  const headY = gaze.y * 2.5
  const headRot = gaze.x * 4.2

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 360 320"
      aria-hidden
      onPointerEnter={mode === 'card' ? () => setWaving(true) : undefined}
      onPointerLeave={mode === 'card' ? () => setWaving(false) : undefined}
      className={className}
      style={{ overflow: 'visible' }}
    >
      <defs>
        <linearGradient id="rig-coat" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#d89b63" />
          <stop offset="52%" stopColor="#b97545" />
          <stop offset="100%" stopColor="#7c4734" />
        </linearGradient>
        <linearGradient id="rig-crown" x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor="#463f6f" />
          <stop offset="68%" stopColor="#6c5d8d" />
          <stop offset="100%" stopColor="#b97545" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="rig-cream" x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor="#fffaf0" />
          <stop offset="65%" stopColor="#f2e3cd" />
          <stop offset="100%" stopColor="#d8c0a2" />
        </linearGradient>
        <linearGradient id="rig-ear-in" x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor="#7d6aa1" />
          <stop offset="45%" stopColor="#e6bfb0" />
          <stop offset="100%" stopColor="#f6ecdc" />
        </linearGradient>
        <linearGradient id="rig-rim-l" x1="0" y1="0" x2="1" y2="0.5">
          <stop offset="0%" stopColor="#b8aaf2" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#b8aaf2" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="rig-rim-r" x1="1" y1="0" x2="0" y2="0.5">
          <stop offset="0%" stopColor="#ffd3b6" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#ffd3b6" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="rig-iris" cx="0.45" cy="0.38" r="0.62">
          <stop offset="0%" stopColor="#c87b32" />
          <stop offset="55%" stopColor="#6f3b1d" />
          <stop offset="100%" stopColor="#261718" />
        </radialGradient>
        <linearGradient id="rig-paw-arm" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#dfaa76" />
          <stop offset="60%" stopColor="#b97545" />
          <stop offset="100%" stopColor="#814d38" />
        </linearGradient>
        <radialGradient id="rig-nose" cx="0.42" cy="0.34" r="0.66">
          <stop offset="0%" stopColor="#5c5670" />
          <stop offset="55%" stopColor="#2a2538" />
          <stop offset="100%" stopColor="#14111d" />
        </radialGradient>
        <clipPath id="rig-eye-l">
          <ellipse cx="144" cy="166" rx="22" ry="23" />
        </clipPath>
        <clipPath id="rig-eye-r">
          <ellipse cx="216" cy="166" rx="22" ry="23" />
        </clipPath>
      </defs>

      {/* ── Torso & shoulders (breathing bone) ──────────────────────────── */}
      <g className="rig-torso">
        <path
          d="M96 322 C96 276 118 242 152 232 L208 232 C242 242 264 276 264 322 Z"
          fill="url(#rig-coat)"
        />
        {/* Left & right indigo shoulder shadows */}
        <path
          d="M96 322 C98 282 114 252 138 238 C126 262 122 290 124 322 Z"
          fill="#413968"
          opacity="0.62"
        />
        <path
          d="M264 322 C262 282 246 252 222 238 C234 262 238 290 236 322 Z"
          fill="#413968"
          opacity="0.38"
        />
        {/* Cream chest fluff */}
        <path
          d="M140 234 L132 258 L142 264 L135 288 L150 286 L156 322 L204 322 L210 286 L225 288 L218 264 L228 258 L220 234 Z"
          fill="url(#rig-cream)"
        />
        {/* Subtle rim lights */}
        <path d="M98 318 C99 278 117 248 148 234" fill="none" stroke="url(#rig-rim-l)" strokeWidth="4" strokeLinecap="round" />
        <path d="M262 318 C261 278 243 248 212 234" fill="none" stroke="url(#rig-rim-r)" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* ── Resting left paw gripping the bottom screen bezel ───────────── */}
      <g className="rig-rest-paw">
        <ellipse cx="122" cy="306" rx="28" ry="18" fill="url(#rig-cream)" />
        <ellipse cx="122" cy="308" rx="26" ry="15" fill="none" stroke="#c8ad8d" strokeWidth="1.5" opacity="0.6" />
        <path d="M110 301 Q110 311 112 318 M122 299 Q122 310 122 319 M134 301 Q134 311 132 318" stroke="#9e8068" strokeWidth="2.4" strokeLinecap="round" opacity="0.65" />
      </g>

      {/* ── Articulated waving right arm & paw (shoulder + wrist bones) ──── */}
      <g className={waving ? 'rig-arm rig-arm-wave' : 'rig-arm'}>
        {/* Forearm */}
        <path
          d="M236 286 C250 264 264 242 278 224 L302 238 C288 266 270 296 254 322 L222 322 Z"
          fill="url(#rig-paw-arm)"
        />
        <path d="M242 284 C256 262 268 242 280 226" fill="none" stroke="url(#rig-rim-r)" strokeWidth="3.5" strokeLinecap="round" opacity="0.85" />
        {/* Wrist-pivoted paw */}
        <g className={waving ? 'rig-paw rig-paw-wave' : 'rig-paw'}>
          {/* Paw silhouette */}
          <ellipse cx="294" cy="212" rx="28" ry="26" fill="#f3e5cf" stroke="#b97545" strokeWidth="3" />
          {/* Toes */}
          <ellipse cx="272" cy="193" rx="8.5" ry="11" transform="rotate(-24 272 193)" fill="#f3e5cf" stroke="#b97545" strokeWidth="2.2" />
          <ellipse cx="288" cy="184" rx="8.5" ry="11.5" transform="rotate(-6 288 184)" fill="#f3e5cf" stroke="#b97545" strokeWidth="2.2" />
          <ellipse cx="305" cy="186" rx="8.5" ry="11" transform="rotate(14 305 186)" fill="#f3e5cf" stroke="#b97545" strokeWidth="2.2" />
          <ellipse cx="317" cy="200" rx="7.5" ry="10" transform="rotate(34 317 200)" fill="#f3e5cf" stroke="#b97545" strokeWidth="2.2" />
          {/* Cute dark-slate paw pads */}
          <ellipse cx="293" cy="215" rx="12" ry="9.5" fill="#463f56" />
          <ellipse cx="291" cy="212" rx="5" ry="3" fill="#6b617f" opacity="0.5" />
          <circle cx="274" cy="194" r="4.5" fill="#463f56" />
          <circle cx="289" cy="185" r="4.7" fill="#463f56" />
          <circle cx="304" cy="187" r="4.5" fill="#463f56" />
          <circle cx="316" cy="201" r="4" fill="#463f56" />
        </g>
      </g>

      {/* ── Articulated head (tracks cursor + playful tilt) ──────────────── */}
      <g
        style={{
          transformOrigin: '180px 236px',
          transform: `translate(${headX}px, ${headY}px) rotate(${headRot}deg)`,
          transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <g className="rig-head-idle">
          {/* Left Ear bone */}
          <g className="rig-ear-l">
            <path
              d="M114 142 L94 64 C92 54 102 48 110 54 L156 96 Z"
              fill="url(#rig-coat)"
            />
            <path
              d="M114 142 L94 64 C92 54 102 48 110 54 L126 70 L118 118 Z"
              fill="#3e3764"
              opacity="0.72"
            />
            <path
              d="M118 130 L106 74 L144 102 Z"
              fill="url(#rig-ear-in)"
            />
            <path d="M96 68 L113 134" fill="none" stroke="url(#rig-rim-l)" strokeWidth="3.5" strokeLinecap="round" />
          </g>

          {/* Right Ear bone */}
          <g className="rig-ear-r">
            <path
              d="M246 142 L266 64 C268 54 258 48 250 54 L204 96 Z"
              fill="url(#rig-coat)"
            />
            <path
              d="M246 142 L266 64 C268 54 258 48 250 54 L234 70 L242 118 Z"
              fill="#3e3764"
              opacity="0.58"
            />
            <path
              d="M242 130 L254 74 L216 102 Z"
              fill="url(#rig-ear-in)"
            />
            <path d="M264 68 L247 134" fill="none" stroke="url(#rig-rim-r)" strokeWidth="3.5" strokeLinecap="round" />
          </g>

          {/* Skull + fluffy cheek tufts */}
          <path
            d="M180 88
               C218 88 248 114 254 148
               L272 162 L258 176 L268 192 L248 202
               C236 226 212 246 180 246
               C148 246 124 226 112 202
               L92 192 L102 176 L88 162 L106 148
               C112 114 142 88 180 88 Z"
            fill="url(#rig-coat)"
          />
          {/* Twilight-indigo crown stripe */}
          <path
            d="M180 88 C202 88 218 100 222 122 C208 134 196 144 180 144 C164 144 152 134 138 122 C142 100 158 88 180 88 Z"
            fill="url(#rig-crown)"
          />
          {/* Cute top hair tuft */}
          <path d="M164 93 L172 78 L180 89 L188 76 L195 92 Z" fill="#b97545" />
          {/* Left/right cream eyebrow marks */}
          <ellipse cx="148" cy="134" rx="14" ry="7.5" transform="rotate(-14 148 134)" fill="#f8eddc" opacity="0.92" />
          <ellipse cx="212" cy="134" rx="14" ry="7.5" transform="rotate(14 212 134)" fill="#f8eddc" opacity="0.92" />
          {/* Lower cream cheek mask */}
          <path
            d="M110 176 C126 172 146 178 160 188 L200 188 C214 178 234 172 250 176 C248 216 218 244 180 244 C142 244 112 216 110 176 Z"
            fill="url(#rig-cream)"
          />
          {/* Face rim highlights */}
          <path d="M107 150 L92 163 L103 176 L94 191" fill="none" stroke="url(#rig-rim-l)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M253 150 L268 163 L257 176 L266 191" fill="none" stroke="url(#rig-rim-r)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

          {/* ── Left eye (tracking pupil + blinking eyelid) ─────────────── */}
          <g>
            <ellipse cx="144" cy="166" rx="22" ry="23" fill="#fffaf2" stroke="#5e433a" strokeWidth="2.2" />
            <g clipPath="url(#rig-eye-l)">
              <g
                style={{
                  transform: `translate(${px}px, ${py}px)`,
                  transition: 'transform 110ms ease-out',
                }}
              >
                <circle cx="144" cy="167" r="15.5" fill="url(#rig-iris)" />
                <circle cx="144" cy="167" r="8.5" fill="#18121a" />
                {/* Signature crescent-moon catchlight */}
                <circle cx="151" cy="158" r="5" fill="#fffdf7" />
                <circle cx="137" cy="174" r="2.2" fill="#ffe7c2" opacity="0.85" />
              </g>
              {/* Blinking eyelid */}
              <rect
                x="120"
                y="141"
                width="48"
                height="50"
                fill="#8e5b44"
                style={{
                  transformOrigin: '144px 141px',
                  transform: `scaleY(${blinking ? 1 : 0})`,
                  transition: 'transform 90ms ease-in-out',
                }}
              />
            </g>
            {blinking && (
              <path d="M124 167 Q144 176 164 167" fill="none" stroke="#2c2230" strokeWidth="3.5" strokeLinecap="round" />
            )}
          </g>

          {/* ── Right eye (tracking pupil + blinking eyelid) ────────────── */}
          <g>
            <ellipse cx="216" cy="166" rx="22" ry="23" fill="#fffaf2" stroke="#5e433a" strokeWidth="2.2" />
            <g clipPath="url(#rig-eye-r)">
              <g
                style={{
                  transform: `translate(${px}px, ${py}px)`,
                  transition: 'transform 110ms ease-out',
                }}
              >
                <circle cx="216" cy="167" r="15.5" fill="url(#rig-iris)" />
                <circle cx="216" cy="167" r="8.5" fill="#18121a" />
                <circle cx="223" cy="158" r="5" fill="#fffdf7" />
                <circle cx="209" cy="174" r="2.2" fill="#ffe7c2" opacity="0.85" />
              </g>
              <rect
                x="192"
                y="141"
                width="48"
                height="50"
                fill="#8e5b44"
                style={{
                  transformOrigin: '216px 141px',
                  transform: `scaleY(${blinking ? 1 : 0})`,
                  transition: 'transform 90ms ease-in-out',
                }}
              />
            </g>
            {blinking && (
              <path d="M196 167 Q216 176 236 167" fill="none" stroke="#2c2230" strokeWidth="3.5" strokeLinecap="round" />
            )}
          </g>

          {/* ── Snout, glossy nose & cheerful smile ─────────────────────── */}
          <g
            style={{
              transformOrigin: '180px 198px',
              transform: `translate(${gaze.x * 2.2}px, ${gaze.y * 1.4}px)`,
              transition: 'transform 140ms ease-out',
            }}
          >
            {/* Smile */}
            <path d="M156 212 C164 226 196 226 204 212" fill="#3a232b" stroke="#2e2130" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <ellipse cx="180" cy="221" rx="9" ry="5.5" fill="#e58c9b" />
            {/* Tiny cute canines */}
            <path d="M162 213 L165 219 L168 213 Z M192 213 L195 219 L198 213 Z" fill="#fffaf0" />
            {/* Nose */}
            <path
              d="M165 196 C165 188 195 188 195 196 C195 204 185 210 180 210 C175 210 165 204 165 196 Z"
              fill="url(#rig-nose)"
            />
            <ellipse cx="174" cy="193.5" rx="5.5" ry="2.6" fill="#fff" opacity="0.32" />
            <path d="M180 209 L180 214" stroke="#2e2130" strokeWidth="2.8" strokeLinecap="round" />
          </g>
        </g>
      </g>
    </svg>
  )
}
