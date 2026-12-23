import { cn, Picker, useTooltip, type PickerAction } from '@ollupi/ui'
import { Download, Ellipsis, FolderOpen, Gauge, GitBranch, Globe, ListChecks, ListTodo, SquareTerminal, type LucideIcon } from 'lucide-react'
import { exportThread } from '../../domains/export'
import { togglePanel, usePanel, type Panel } from '../../domains/navigation'
import { useT } from '../../i18n'

const ICONS: Partial<Record<Panel, LucideIcon>> = {
  browser: Globe,
  files: FolderOpen,
  environment: GitBranch,
  terminal: SquareTerminal,
  tasks: ListChecks,
  context: Gauge,
  todos: ListTodo,
}

const button = 'flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-ui text-fg-muted hover:bg-hover hover:text-fg focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none aria-expanded:bg-selected'

export function PanelButtons({ workspace, thread, hub = false }: { workspace: boolean; thread: string | undefined; hub?: boolean }) {
  const panel = usePanel()
  const m = useT().conversation
  const primary = hub ? 'todos' : workspace ? 'files' : 'browser'
  const Icon = ICONS[primary]!
  const tip = useTooltip({ label: m.screen[primary], hint: m.more.about[primary] })
  const tools: (keyof typeof m.more.about)[] = []
  if (primary !== 'browser') tools.push('browser')
  if (primary === 'files') tools.push('environment', 'terminal')
  if (thread) tools.push('tasks', 'context')
  const exports: PickerAction[] = thread
    ? [
        { label: m.more.exportMarkdown, icon: <Download size={14} />, onSelect: () => void exportThread(thread, 'markdown') },
        { label: m.more.exportJson, icon: <Download size={14} />, onSelect: () => void exportThread(thread, 'json') },
      ]
    : []
  return (
    <>
      <button
        type="button"
        aria-label={m.screen[primary]}
        aria-pressed={panel === primary}
        onClick={() => togglePanel(primary)}
        className={cn(button, panel === primary && 'bg-selected text-fg')}
        {...tip.trigger}
      >
        <Icon size={16} aria-hidden />
        <span className="hidden @md:inline">{m.screen[primary]}</span>
      </button>
      {tip.tooltip}
      {tools.length > 0 && (
        <Picker<Panel>
          label={m.more.label}
          width={240}
          value={panel}
          options={tools.map((tool) => {
            const Tool = ICONS[tool]!
            return {
              value: tool,
              label: <span className="flex items-center gap-2" title={m.more.about[tool]}><Tool size={15} />{m.screen[tool]}</span>,
            }
          })}
          onChange={togglePanel}
          actions={exports}
          className={cn(button, panel && panel !== primary && 'bg-selected text-fg')}
        >
          <Ellipsis size={17} aria-hidden />
        </Picker>
      )}
    </>
  )
}
