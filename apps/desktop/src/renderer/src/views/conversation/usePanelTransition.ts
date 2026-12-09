// A panel leaves the way it came: instead of vanishing between two frames,
// it stays mounted for the length of its exit (SidePanel's animate-panel-out)
// and is taken out of the tree after it. Opening is immediate — the panel
// fades in on its own (animate-panel).

import { useEffect, useState } from 'react'
import type { Panel } from '../../domains/navigation'

/** How long a closed panel stays to play its exit; theme.css's panel-out. */
const EXIT_MS = 160

export function usePanelTransition(panel: Panel | undefined): { shown: Panel | undefined; leaving: boolean } {
  const [shown, setShown] = useState(panel)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (panel) {
      setShown(panel)
      setLeaving(false)
      return
    }
    // Nothing was open, or the exit already ran.
    if (!shown) return
    setLeaving(true)
    const timer = setTimeout(() => {
      setShown(undefined)
      setLeaving(false)
    }, EXIT_MS)
    return () => clearTimeout(timer)
  }, [panel, shown])
  return { shown, leaving }
}
