import { describe, expect, it } from 'vitest'
import { advance, parseScenery, places } from './scenery'

describe('scenery preferences', () => {
  it('leaves scenery off until chosen and remembers West Lake as the first destination', () => {
    const defaults = parseScenery(null)
    expect(defaults).toMatchObject({ style: 'default', place: 3, time: null })
    expect(parseScenery('{"style":"unknown"}')).toEqual(defaults)
    expect(parseScenery('{')).toEqual(defaults)
    expect(parseScenery('{"place":10,"time":1440,"weather":4,"density":-1}')).toEqual(defaults)
    expect(places).toHaveLength(10)
    expect(places.filter(([name]) => name.startsWith('中国'))).toHaveLength(4)
  })
  it.each(['earth', 'horizon'])('keeps a saved %s theme on upgrade', (style) => {
    const saved = { ...parseScenery(null), style, density: 1, place: 8 }
    expect(parseScenery(JSON.stringify(saved))).toEqual(saved)
  })
  it('preserves the selected West Lake view and disabled background across sessions', () => {
    const value = { ...parseScenery(null), style: 'default', density: 1, lake: true, favorites: [3], since: 1 }
    const saved = parseScenery(JSON.stringify(value))
    expect(saved).toEqual(value)
    expect(advance(saved, Date.now())).toBe(saved)
  })
  it('migrates the old Off setting to Default without losing the destination', () => {
    const old = parseScenery('{"density":0,"place":6,"style":"horizon"}')
    expect(old).toMatchObject({ style: 'default', density: 2, place: 6 })
  })
  it('counts whole four-day stops and keeps the remaining time', () => {
    const s = { ...parseScenery(null), style: 'earth' as const, since: 1000, place: 9 }
    const stop = 4 * 86400000
    expect(advance(s, stop)).toBe(s)
    expect(advance(s, stop * 2 + 2000)).toMatchObject({ place: 1, since: 1000 + 2 * stop })
  })
})
