import { IconButton } from '@ollupi/ui'
import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { returnToConversation } from '../../domains/conversation'
import { useT } from '../../i18n'

export function BackToChat() {
  const m = useT()
  useEffect(() => {
    const back = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented || event.repeat) return
      if (document.querySelector('[role="dialog"], [data-overlay], dialog[open]')) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]')) return
      event.preventDefault()
      returnToConversation()
    }
    window.addEventListener('keydown', back)
    return () => window.removeEventListener('keydown', back)
  }, [])
  return (
    <IconButton className="bg-surface" label={m.common.returnToChat} hint="Esc" onClick={returnToConversation}>
      <ArrowLeft size={16} />
    </IconButton>
  )
}
