import { create } from 'zustand'

export const places = [
  ['日本 · 河口湖', 'Lake Kawaguchi · Japan'],
  ['日本 · 宫岛', 'Miyajima · Japan'],
  ['中国 · 桂林漓江', 'Li River · China'],
  ['中国 · 杭州西湖', 'West Lake · China'],
  ['中国 · 黄山云海', 'Huangshan · China'],
  ['中国 · 敦煌月牙泉', 'Crescent Lake · China'],
  ['希腊 · 圣托里尼', 'Santorini · Greece'],
  ['法国 · 巴黎塞纳河', 'Paris · France'],
  ['挪威 · 罗弗敦群岛', 'Lofoten · Norway'],
  ['坦桑尼亚 · 塞伦盖蒂', 'Serengeti · Tanzania'],
] as const

export type Style = 'earth' | 'horizon'
export type Scenery = {
  style: Style | 'default'
  place: number
  lake: boolean
  density: number
  weather: number
  time: number | null
  reduce: boolean
  favorites: number[]
  since: number | null
}
const key = 'ollupi.scenery.v1'
const interval = 4 * 24 * 60 * 60 * 1000
const index = (v: unknown, length: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < length

export function parseScenery(value: string | null): Scenery {
  let v: Partial<Scenery> = {}
  try {
    v = JSON.parse(value ?? '{}') ?? {}
  } catch {
    /* use defaults */
  }
  return {
    // Older builds used zero intensity to disable scenery.
    style: v.density !== 0 && (v.style === 'horizon' || v.style === 'earth') ? v.style : 'default',
    place: index(v.place, places.length) ? v.place : 3,
    lake: v.lake === true,
    density: index(v.density, 4) && v.density > 0 ? v.density : 2,
    weather: index(v.weather, 3) ? v.weather : 0,
    time: index(v.time, 1440) ? v.time : null,
    reduce: v.reduce === true,
    favorites: Array.isArray(v.favorites) ? v.favorites.filter((x) => index(x, places.length)) : [],
    since: typeof v.since === 'number' && v.since > 0 && v.since <= Date.now() ? v.since : null,
  }
}

export function advance(s: Scenery, now: number): Scenery {
  if (!s.since || s.style === 'default') return s
  const steps = Math.floor((now - s.since) / interval)
  if (steps < 1) return s
  return { ...s, place: (s.place + steps) % places.length, since: s.since + steps * interval }
}

function load() {
  try {
    return parseScenery(localStorage.getItem(key))
  } catch {
    return parseScenery(null)
  }
}
export const useScenery = create<Scenery>()(() => load())
export function configure(patch: Partial<Scenery>) {
  useScenery.setState(patch)
  localStorage.setItem(key, JSON.stringify(useScenery.getState()))
}
export function chooseScenery(style: Scenery['style']) {
  const s = useScenery.getState()
  if (style === s.style) return
  // Do not count days spent without scenery towards the next stop.
  configure({ style, since: s.since && s.style === 'default' ? Date.now() : s.since })
}
export function travel(place: number) {
  const s = useScenery.getState()
  configure({ place: (place + places.length) % places.length, since: s.since ? Date.now() : null })
}
