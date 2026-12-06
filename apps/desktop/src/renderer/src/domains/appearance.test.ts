import { afterEach, expect, it, vi } from 'vitest'
import { desktop } from '../platform/desktop'
import { startAppearance, useAppearance } from './appearance'

vi.mock('../platform/desktop', () => ({
  desktop: { setAppIcon: vi.fn(), setColorScheme: vi.fn() },
}))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it.each([
  ['orbital', 'stone'],
  ['dusk', 'dusk'],
  ['blueprint', 'blueprint'],
])('applies the saved %s appearance on upgrade', (saved, expected) => {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => ({ 'ollupi.theme': saved, 'ollupi.colorScheme': 'dark' })[key],
  })
  vi.stubGlobal('document', { documentElement: { dataset: {} } })

  startAppearance()

  expect(useAppearance.getState()).toEqual({ theme: expected, scheme: 'dark' })
  expect(document.documentElement.dataset.theme).toBe(expected)
  expect(desktop.setAppIcon).toHaveBeenCalledWith(expected)
  expect(desktop.setColorScheme).toHaveBeenCalledWith('dark')
})
