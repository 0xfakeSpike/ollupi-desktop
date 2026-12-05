// An interpretation of Tianwen-2's July 2 view of 2016 HO3. Surface
// contours and the spacecraft approach are illustrative, not telemetry.
import { useId } from 'react'

const limb = 'M82 70 86 63 92 61 95 50 102 45 118 42 127 39 138 41 153 39 162 34 184 33 196 32 205 44 215 51 225 55 230 65 230 76 237 88 239 102 242 116 235 119 229 125 215 122 202 128 184 130 177 119 164 110 149 105 138 98 124 96 112 94 103 83 94 80 Z'

export function OrbitalChart({ className, compact = false }: { className?: string; compact?: boolean }) {
  const hatch = useId()
  return (
    <svg viewBox="0 0 400 172" aria-hidden focusable="false" className={className} fill="none" stroke="currentColor" strokeLinejoin="round">
      <defs>
        <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(34)">
          <path d="M0 0v4" strokeWidth=".85" />
        </pattern>
      </defs>
      <g strokeWidth=".7" opacity=".48">
        <path d="M17 114C69 82 111 45 163 30S282 10 325 30" strokeDasharray="1 5" />
        <path d="M57 145C142 160 219 141 267 114S321 76 336 61" strokeDasharray="4 5" />
        <path d="M32 60h7m-3.5-3.5v7m210-44h5m-2.5-2.5v5m115 88h6m-3-3v6" />
      </g>
      <g fill="currentColor" stroke="none" opacity=".65">
        {[[22,82],[46,32],[72,109],[115,24],[151,154],[259,44],[285,157],[365,35],[382,81],[345,132]].map(([x,y]) =>
          <circle key={x} cx={x} cy={y} r="1" />)}
      </g>
      <path d={limb} fill="var(--ol-canvas)" strokeWidth="1.5" />
      <path d="m83 70 13 4 11-1 11 5 9 8 18 2 12 6 13 3 11 11 13 8 13-1 14 4 12-4 8 1-5 3-7 5-14-3-13 6-18 2-7-11-13-9-15-5-11-7-14-2-12-2-9-11-9-3Z" fill={`url(#${hatch})`} strokeWidth=".7" />
      <g strokeWidth=".8" opacity=".7">
        <path d="m93 61 14-5 12 2 8-6 14-2 9 2m-48 11 12 1 9-2 11 5 12-4 13 3 9-6m-45 16 10 2 10-3 14 5 12 1 13 11 15 7 7 7 12 1" />
        <path d="m157 40 9 3 12-4 11 1 9 10 12 4 9 10 2 12 7 10m-63-34 13-6 10 3 6 9 11 4 5 9m-31 1 9-7 8 4 4 9m9 5 10 8 2 10 8 5m-78-19 9 2 7 6m35 16 9 2 7-3" />
        <path d="m111 52 6-2m29 6 5-1m21 13 4-3m28 12 4 2m-15 28 6 3m25-13 3 4" />
      </g>
      {/* Twin fan arrays, viewed obliquely, with the sampling head below the bus. */}
      <g transform="translate(298 65) rotate(23)" fill="var(--ol-canvas)" strokeWidth="1.1">
        <path d="M-24 0h48" />
        {[-23, 23].map((x) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <ellipse rx="11" ry="7" /><ellipse rx="6" ry="3.8" strokeWidth=".6" />
            <path d="M-11 0h22M0-7V7m-8-12L8 5M-8 5 8-5" strokeWidth=".7" />
          </g>
        ))}
        <path d="m-6-5 7-3 6 4v10l-8 2-5-4Zm0 0 6 3 7-2M0-2v10M-3 7l-2 7-5 3m-2-1 3 3" />
      </g>
      {!compact && (
        <g stroke="none" fill="currentColor" fontFamily="var(--ol-font-mono)" fontSize="8" letterSpacing="1">
          <path d="M114 101 94 122H47m275-64 13-12h29" fill="none" stroke="currentColor" strokeWidth=".7" opacity=".55" />
          <text x="46" y="135">2016 HO3</text>
          <text x="299" y="39">TIANWEN-2</text>
        </g>
      )}
    </svg>
  )
}
