// Frequent tools stay beside the title. On narrow screens the plan
// and context share the menu with export.
import { useLayoutEffect, useRef, useState } from 'react'
import { cn, TileMenu, useTooltip } from '@ollupi/ui'
import { Download, Ellipsis, FolderTree, Gauge, Globe, ListChecks, ListTodo, SquareTerminal, type LucideIcon } from 'lucide-react'
import { exportThread } from '../../domains/export'
import { togglePanel, usePanel, type Panel } from '../../domains/navigation'
import { useT } from '../../i18n'

const ICONS: Partial<Record<Panel, LucideIcon>> = {
  browser: Globe,
  files: FolderTree,
  terminal: SquareTerminal,
  tasks: ListChecks,
  context: Gauge,
  todos: ListTodo,
}

// Buttons on the canvas; in a narrow header (the window, or a panel beside
// the conversation) only their icons stay, and the tooltip names them.
const panelButton =
  'flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-ui font-semibold transition-colors duration-100 ease-standard focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none'
// On reads like a switch that is on: moss, so the open panel's button is
// found at a glance among its neighbours.
const state = (on: boolean) => (on ? 'bg-ink text-ink-fg hover:opacity-90' : 'text-fg-muted hover:bg-hover hover:text-fg')

/** workspace: the workspace's own panels are offered (files and
 * terminal); thread: the conversation's (plan, context) and its export;
 * hub: the Super Agent's, whose plan (todos) comes first and whose folder
 * holds no project's files, so it has the browser and the conversation's
 * panels only. Put it in a header that is an `@container`. */
export function PanelButtons({ workspace, thread, hub = false }: { workspace: boolean; thread: string | undefined; hub?: boolean }) {
  const panel = usePanel()
  const m = useT()
  const t = m.conversation.more
  const own = workspace && !hub
  const tools = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(false)
  useLayoutEffect(() => {
    const header = tools.current?.parentElement
    if (!header) return
    const observe = new ResizeObserver(([entry]) => setWide((entry?.contentRect.width ?? 0) >= 1024))
    observe.observe(header)
    return () => observe.disconnect()
  }, [])
  const primary: Panel[] = [
    ...(hub ? (['todos'] as const) : []),
    'browser',
    ...(own ? (['files', 'terminal'] as const) : []),
  ]
  const secondary: Panel[] = thread ? ['tasks', 'context'] : []
  const panels = wide ? [...primary, ...secondary] : primary
  const extra = wide ? [] : secondary
  const tiles = extra.map((p) => {
    const Icon = ICONS[p]!
    return { value: p, label: m.conversation.screen[p], icon: <Icon size={14} aria-hidden /> }
  })
  return (
    <div ref={tools} className="flex shrink-0 items-center gap-1.5">
      {panels.map((p) => (
        <PanelButton key={p} panel={p} on={panel === p} />
      ))}
      {thread && (
        <TileMenu
          label={wide ? t.export : t.label}
          value={panel ?? undefined}
          tiles={tiles}
          onPick={togglePanel}
          actions={[
            { label: t.exportMarkdown, icon: <Download size={14} aria-hidden />, onSelect: () => void exportThread(thread, 'markdown') },
            { label: t.exportJson, icon: <Download size={14} aria-hidden />, onSelect: () => void exportThread(thread, 'json') },
          ]}
          className={cn(panelButton, state(!!panel && extra.includes(panel)))}
        >
          {wide ? <Download size={14} aria-hidden /> : <Ellipsis size={16} aria-hidden />}
        </TileMenu>
      )}
    </div>
  )
}

function PanelButton({ panel, on }: { panel: Panel; on: boolean }) {
  const m = useT()
  const Icon = ICONS[panel]!
  const name = m.conversation.screen[panel]
  const { trigger, tooltip } = useTooltip({ label: name, hint: m.conversation.more.about[panel as keyof typeof m.conversation.more.about] })
  return (
    <>
      <button
        type="button"
        aria-label={name}
        aria-pressed={on}
        onClick={() => togglePanel(panel)}
        className={cn(panelButton, state(on), '@3xl:px-3')}
        {...trigger}
      >
        <Icon size={14} aria-hidden />
        <span className="hidden @3xl:inline">{name}</span>
      </button>
      {tooltip}
    </>
  )
}
