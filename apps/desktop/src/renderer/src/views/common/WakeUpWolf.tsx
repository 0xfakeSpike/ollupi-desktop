// Cinematic 4-keyframe 3D Dusk Wolf wake-up story:
//   sleep (盘卧睡觉) -> stretch (睁眼伸懒腰) -> rise (起身转身) -> emblem (侧身坐姿 -> 月夜圆标)
// Zero video decoding overhead, zero hand-drawn SVG: pure pixel-locked 3D PNG
// frames crossfaded with soft breathing & twilight halo choreography.

import { useEffect, useState } from 'react'
import wakeEmblem from '../../assets/wolf/wake_emblem.png'
import wakeRise from '../../assets/wolf/wake_rise.png'
import wakeSleep from '../../assets/wolf/wake_sleep.png'
import wakeStretch from '../../assets/wolf/wake_stretch.png'
import { EMBLEM_DUSK } from './wolfArt'

type Stage = 'sleep' | 'stretch' | 'rise' | 'sit' | 'emblem'

const FRAMES: { id: Exclude<Stage, 'emblem'>; src: string }[] = [
  { id: 'sleep', src: wakeSleep },
  { id: 'stretch', src: wakeStretch },
  { id: 'rise', src: wakeRise },
  { id: 'sit', src: wakeEmblem },
]

export function WakeUpWolf({
  mode,
  className,
}: {
  /** 'breakout': plays full screen-edge wake-up -> iconic Dusk emblem -> soft exit.
   *  'card': plays wake-up -> rests calmly in the iconic sitting pose (click to replay). */
  mode: 'breakout' | 'card'
  className?: string
}) {
  const [run, setRun] = useState(0)
  const [stage, setStage] = useState<Stage>(() =>
    matchMedia('(prefers-reduced-motion: reduce)').matches ? 'sit' : 'sleep',
  )

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setStage('sit')
      return
    }
    setStage('sleep')
    const timers = [
      setTimeout(() => setStage('stretch'), 1050),
      setTimeout(() => setStage('rise'), 2050),
      setTimeout(() => setStage('sit'), 2950),
    ]
    if (mode === 'breakout') {
      timers.push(setTimeout(() => setStage('emblem'), 3850))
    }
    return () => timers.forEach(clearTimeout)
  }, [mode, run])

  const showMoon = stage === 'emblem'
  const stageClass =
    stage === 'sleep'
      ? 'wake-sleep'
      : stage === 'stretch'
        ? 'wake-stretch'
        : stage === 'rise'
          ? 'wake-rise'
          : 'wake-sit'

  return (
    <div
      role="presentation"
      onClick={mode === 'card' ? () => setRun((n) => n + 1) : undefined}
      title={mode === 'card' ? 'Click to replay' : undefined}
      className={[
        'relative flex aspect-[560/480] items-end justify-center select-none',
        mode === 'card' ? 'cursor-pointer' : 'pointer-events-none',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Ambient twilight glow blooming softly as the wolf wakes */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-[12%] bottom-[8%] h-[68%] rounded-full blur-2xl transition-all duration-700"
        style={{
          background:
            stage === 'emblem' || stage === 'sit'
              ? 'radial-gradient(circle, rgb(231 195 178 / 0.42) 0%, rgb(141 128 179 / 0.34) 48%, transparent 74%)'
              : 'radial-gradient(circle, rgb(141 128 179 / 0.34) 0%, rgb(61 55 104 / 0.16) 52%, transparent 74%)',
          transform: stage === 'stretch' ? 'scale(1.08)' : stage === 'sleep' ? 'scale(0.92)' : 'scale(1)',
        }}
      />

      {/* Crossfading pixel-locked 3D keyframes */}
      <div
        className={[
          'relative size-full transition-all duration-700 ease-out',
          stageClass,
          showMoon ? 'scale-90 opacity-0' : 'opacity-100',
        ].join(' ')}
      >
        {FRAMES.map((frame) => {
          const active = stage === frame.id
          return (
            <img
              key={frame.id}
              src={frame.src}
              alt=""
              draggable={false}
              className="pointer-events-none absolute inset-0 size-full object-contain object-bottom drop-shadow-[0_18px_28px_rgba(6,5,14,0.58)] transition-opacity duration-500 ease-in-out select-none"
              style={{ opacity: active ? 1 : 0 }}
            />
          )
        })}
      </div>

      {/* Final morph target: the iconic Ollupi Dusk moon emblem */}
      {mode === 'breakout' && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center transition-all duration-700 ease-[cubic-bezier(0.22,1.18,0.36,1)]"
          style={{
            opacity: showMoon ? 1 : 0,
            transform: showMoon ? 'scale(1) translateY(0)' : 'scale(0.76) translateY(18px)',
          }}
        >
          <svg
            viewBox="0 0 100 100"
            className="size-[42%] drop-shadow-[0_20px_44px_rgba(20,16,38,0.72)]"
            dangerouslySetInnerHTML={{ __html: EMBLEM_DUSK }}
          />
        </div>
      )}
    </div>
  )
}
