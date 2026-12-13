import { afterEach, expect, it, vi } from 'vitest'
import { desktop } from '../platform/desktop'
import { setTheme, startAppearance, useAppearance } from './appearance'

vi.mock('../platform/desktop', () => ({
  desktop: { setAppIcon: vi.fn(), setColorScheme: vi.fn() },
}))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it.each([
  ['orbital', 'dusk'],
  ['dusk', 'dusk'],
  ['blueprint', 'blueprint'],
  ['mono', 'mono'],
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

it('keeps the selected theme independent of the light or dark preference', () => {
  const saved = new Map([['ollupi.colorScheme', 'system']])
  vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key), setItem: (key: string, value: string) => saved.set(key, value) })
  vi.stubGlobal('document', { documentElement: { dataset: {} } })

  setTheme('mono')
  expect(document.documentElement.dataset.theme).toBe('mono')
  expect(saved.get('ollupi.theme')).toBe('mono')
  startAppearance()
  expect(useAppearance.getState()).toEqual({ theme: 'mono', scheme: 'system' })
})
