import { useEffect, useRef, useState } from 'react'
import { advance, configure, useScenery, type Style } from '../../domains/scenery'

const photos = import.meta.glob<string>('./earth/*.png', { eager: true, query: '?url', import: 'default' })
const focus = [
  '75% 54%',
  '85% 54%',
  '89% 78%',
  '79% 54%',
  '70% 54%',
  '78% 54%',
  '75% 54%',
  '70% 54%',
  '73% 54%',
  '56% 54%',
  '71% 54%',
]

export function minutes() {
  const d = new Date()
  return d.getHours() * 60 + Math.floor(d.getMinutes() / 5) * 5
}

function useClock(live: boolean) {
  const [now, set] = useState(minutes)
  useEffect(() => {
    if (!live) return
    function tick() {
      if (!document.hidden) set(minutes())
    }
    tick()
    const id = window.setInterval(tick, 30000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [live])
  return now
}

/** Keep the last fully drawn layer visible until its replacement is ready. */
export function Landscape({ style }: { style: Style }) {
  const { place, lake, weather, time, reduce } = useScenery()
  const now = useClock(style === 'horizon' && time === null)
  const photo = place === 3 && lake ? 10 : place
  const hour = style === 'horizon' ? (time ?? now) : 0
  const sky = style === 'horizon' ? weather : 0
  const url = style === 'earth' ? photos['./earth/' + String(photo + 1).padStart(2, '0') + '.png'] : null
  const holder = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = holder.current!
    let disposed = false
    function show(next: HTMLCanvasElement | HTMLImageElement) {
      if (disposed) return
      const previous = host.lastElementChild
      host.replaceChildren(...(previous ? [previous, next] : [next]))
      if (previous && !useScenery.getState().reduce && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const anim = next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1050, easing: 'ease-in-out' })
        anim.onfinish = () => previous.remove()
      } else previous?.remove()
    }
    if (url) {
      const img = new Image()
      img.style.objectPosition = focus[photo]!
      img.src = url
      void img
        .decode()
        .then(() => show(img))
        .catch(() => {})
      return () => {
        disposed = true
      }
    }
    const worker = new Worker(new URL('./horizon.worker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<ImageBitmap>) => {
      const canvas = document.createElement('canvas')
      canvas.width = data.width
      canvas.height = data.height
      canvas.style.objectPosition = '58% 55%'
      canvas.getContext('bitmaprenderer')!.transferFromImageBitmap(data)
      show(canvas)
      worker.terminate()
    }
    worker.postMessage({ place, time: hour, weather: sky })
    return () => {
      disposed = true
      worker.terminate()
    }
  }, [url, place, photo, hour, sky])
  useEffect(() => {
    if (reduce) holder.current?.getAnimations({ subtree: true }).forEach((a) => a.finish())
  }, [reduce])
  return <div ref={holder} className="landscape" aria-hidden />
}

export function Backdrop() {
  const { style, density, since } = useScenery()
  useEffect(() => {
    if (!since || style === 'default') return
    function tick() {
      const field = document.activeElement
      if (document.hidden || (field instanceof HTMLTextAreaElement && field.value.trim()) || field?.closest('input, [contenteditable=true]')) return
      const s = useScenery.getState()
      const next = advance(s, Date.now())
      if (s !== next) configure(next)
    }
    tick()
    const id = window.setInterval(tick, 60000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [since, style])
  return style !== 'default' ? (
    <div className="scenic-bg" data-density={density}>
      <Landscape style={style} />
    </div>
  ) : null
}
