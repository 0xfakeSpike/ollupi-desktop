import { groupByWorkspace } from '@ollupi/core'
import { cn, useTooltip } from '@ollupi/ui'
import { ArrowDown, Blocks, Bookmark, ChartColumn, Clock, Cpu, FolderPlus, Plus, Radar, Search, Settings } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { openNewDraft } from '../../domains/drafts'
import { go, useNavigation } from '../../domains/navigation'
import { profileName, useProfile } from '../../domains/profile'
import { useThreads } from '../../domains/threads'
import { addWorkspace, openRadar, useWorkspaces } from '../../domains/workspaces'
import { useT } from '../../i18n'
import { UpdatePrompt } from '../common/Update'
import { ConnectionStatus } from './ConnectionStatus'
import { ArchivedThreads } from './ArchivedThreads'
import { ArchivedWorkspaces } from './ArchivedWorkspaces'
import { SuperAgentEntry } from './SuperAgentEntry'
import { ThreadGroup } from './ThreadGroup'
import { Wordmark } from '../common/Wordmark'
import { Dragonfly } from '../common/Wolf'

/** The app's navigation. A screen with categories of its own (memory,
 * capabilities, settings…) lists them beside this, inside the screen. */
export function Sidebar() {
  const workspaces = useWorkspaces((s) => s.list)
  const threads = useThreads((s) => s.list)
  const screen = useNavigation((s) => s.screen)
  const t = useT()
  const m = t.shell.sidebar
  const profile = useProfile((s) => s.list.find((p) => p.id === s.current))
  const groups = useMemo(() => groupByWorkspace(workspaces, threads), [workspaces, threads])
  const list = useRef<HTMLDivElement>(null)
  const hidden = useHiddenWaiting(list)

  return (
    <aside className="flex w-70 shrink-0 flex-col">
      {/* Level with the screen's 40px header; the traffic lights sit here, and
          the wordmark at its far end, so the app is named on every screen.
          Under dusk a dragonfly rests in the space between. */}
      <div className="drag flex h-10 shrink-0 items-center justify-end pr-5.5">
        <Dragonfly className="pointer-events-none mr-auto ml-38 h-7 w-auto -rotate-6" />
        <Wordmark className="h-5 w-auto text-fg-muted" />
      </div>
      {/* A new thing is the one action; searching sits beside it as a capsule. */}
      <nav className="sidebar-actions flex gap-1.5 px-1.5">
        <button
          type="button"
          onClick={openNewDraft}
          aria-current={screen.kind === 'draft' && !screen.workspaceId ? 'page' : undefined}
          className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-ink px-4 text-ui font-semibold text-ink-fg transition-opacity duration-100 ease-standard hover:opacity-90 active:scale-95 focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none"
        >
          <Plus size={16} className="shrink-0" />
          <span className="truncate">{m.newThread}</span>
          <kbd className="ml-auto font-sans text-small font-medium opacity-75">⌘N</kbd>
        </button>
        <CapsuleButton label={m.search} hint="⌘K" active={screen.kind === 'search'} onClick={() => go({ kind: 'search' })}>
          <Search size={16} />
        </CapsuleButton>
      </nav>
      <div className="flex min-h-0 flex-1 flex-col">
      {/* The paired 6px scrollbar gutters align the areas with the nav above. */}
      <div ref={list} className="sidebar-list fade-edges scroll-centered min-h-0 flex-1 overflow-y-auto pt-1 pb-2">
        {/* The Super Agent heads the map: it is where work for every project starts. */}
        <SuperAgentEntry />
        <button type="button" onClick={() => void openRadar()} aria-current={screen.kind === 'radar' ? 'page' : undefined}
          className="sidebar-agent mt-1 flex h-10 w-full items-center gap-2 rounded-2xl bg-canvas/55 px-3 text-ui font-medium hover:bg-hover aria-[current=page]:bg-ink/10 aria-[current=page]:text-ink">
          <Radar size={16} aria-hidden /> Radar
        </button>
        {groups
          .filter((g) => g.workspace.kind === 'project')
          .map((g) => (
            <ThreadGroup key={g.workspace.id} workspace={g.workspace} threads={g.threads} />
          ))}
        {/* Adding one is occasional, so it ends the workspaces rather than leading the sidebar. */}
        <button
          type="button"
          onClick={() => void addWorkspace()}
          className="mt-1 flex h-9 w-full items-center gap-2 rounded-full px-2 text-left text-small font-medium text-fg-muted transition-colors duration-100 ease-standard hover:bg-hover hover:text-fg focus-visible:inset-ring-3 focus-visible:inset-ring-focus focus-visible:outline-none"
        >
          <FolderPlus size={14} className="shrink-0" />
          {m.addWorkspace}
        </button>
        {/* What was started in no project: each environment's own folder, on the bare ground. */}
        {groups
          .filter((g) => g.workspace.kind === 'scratch')
          .map((g) => (
            <ThreadGroup key={g.workspace.id} workspace={g.workspace} threads={g.threads} />
          ))}
        <ArchivedThreads />
        <ArchivedWorkspaces workspaces={workspaces.filter((w) => w.archivedAt)} />
      </div>
      {/* Something waits for you further down the map: say so at its edge,
          in a band of its own so it covers no row. */}
      {hidden.count > 0 && (
        <div className="flex shrink-0 justify-center pb-1">
          <button
            type="button"
            onClick={hidden.reveal}
            className="flex h-8 animate-enter items-center gap-1.5 rounded-full bg-accent px-3.5 text-small font-semibold whitespace-nowrap text-accent-fg focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none motion-reduce:animate-fade"
          >
            {m.areaWaiting(hidden.count)}
            <ArrowDown size={14} aria-hidden className={hidden.above ? 'rotate-180' : undefined} />
          </button>
        </div>
      )}
      </div>
      <div className="flex flex-col gap-1 px-3.5 pt-2 pb-3">
        <UpdatePrompt />
        <ConnectionStatus />
        {/* Both groups share three equal columns. */}
        <div className="-mx-1.5 grid grid-cols-3 gap-y-1 border-t border-line pt-2">
          <div role="group" aria-label={m.platform} className="contents">
            <NavItem icon={<Cpu size={14} />} active={screen.kind === 'models'} onClick={() => go({ kind: 'models' })}>
              {m.models}
            </NavItem>
            <NavItem icon={<ChartColumn size={14} />} active={screen.kind === 'usage'} onClick={() => go({ kind: 'usage' })}>
              {m.usage}
            </NavItem>
            <NavItem icon={<Blocks size={14} />} active={screen.kind === 'capabilities'} onClick={() => go({ kind: 'capabilities', tab: 'skills' })}>
              {m.capabilities}
            </NavItem>
          </div>
          <div role="group" aria-label={m.mine} className="contents">
            <NavItem icon={<Bookmark size={14} />} active={screen.kind === 'memory'} onClick={() => go({ kind: 'memory' })}>
              {m.memory}
            </NavItem>
            <NavItem icon={<Clock size={14} />} active={screen.kind === 'cron'} onClick={() => go({ kind: 'cron' })}>
              {m.cron}
            </NavItem>
            {/* Who you are is one of the settings, the first; its tip says who. */}
            <NavItem
              icon={<Settings size={14} />}
              tip={profileName(profile, t.shell.profiles.unnamed)}
              active={screen.kind === 'settings'}
              onClick={() => go({ kind: 'settings', tab: 'profiles' })}
            >
              {m.settings}
            </NavItem>
          </div>
        </div>
      </div>
    </aside>
  )
}

/** One of the places below the map, a small capsule with its icon and
 * name; the open one sits on the sheet's colour. */
function NavItem({ icon, tip, active, onClick, children }: { icon: ReactNode; tip?: string; active?: boolean; onClick(): void; children: ReactNode }) {
  const tooltip = useTooltip({ label: tip ?? '' })
  const trigger = tip ? tooltip.trigger : {}
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex h-9 min-w-0 items-center gap-1.5 rounded-xl pl-2.5 text-small font-medium tracking-tight [&:lang(en)]:justify-center [&:lang(en)]:gap-1 [&:lang(en)]:pl-0 transition-colors duration-100 ease-standard active:scale-95',
          'focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
          active ? 'bg-canvas font-semibold text-ink shadow-sm' : 'text-fg-muted hover:bg-hover hover:text-fg',
        )}
        {...trigger}
      >
        <span className="shrink-0 [&>svg]:size-4">{icon}</span>
        <span className="truncate">{children}</span>
      </button>
      {tip && tooltip.tooltip}
    </>
  )
}

/** An icon capsule beside the new-thing button, named by its tooltip. */
function CapsuleButton({ label, hint, active, onClick, children }: { label: string; hint?: string; active?: boolean; onClick(): void; children: ReactNode }) {
  const tip = useTooltip({ label, hint })
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        onClick={onClick}
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full bg-canvas text-fg-muted transition-colors duration-100 ease-standard hover:text-fg active:scale-95',
          'focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
          active && 'text-fg shadow-sm',
        )}
        {...tip.trigger}
      >
        {children}
      </button>
      {tip.tooltip}
    </>
  )
}

/** The waiting rows (data-waiting) scrolled out of the sidebar's view, and
 * a way to the first of them. */
function useHiddenWaiting(list: RefObject<HTMLElement | null>) {
  const [count, setCount] = useState(0)
  const [above, setAbove] = useState(false)
  const firstHidden = useRef<HTMLElement | undefined>(undefined)
  useEffect(() => {
    const root = list.current
    if (!root) return
    const shown = new Map<Element, boolean>()
    const update = () => {
      const hidden = [...root.querySelectorAll<HTMLElement>('[data-waiting]')].filter((el) => shown.get(el) === false)
      firstHidden.current = hidden[0]
      setAbove(!!hidden[0] && hidden[0].getBoundingClientRect().top < root.getBoundingClientRect().top)
      setCount(hidden.reduce((n, el) => n + Number(el.dataset.waiting), 0))
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (shown.has(e.target)) shown.set(e.target, e.isIntersecting)
        update()
      },
      { root },
    )
    const watch = () => {
      for (const el of [...shown.keys()]) {
        if (!el.isConnected || !el.hasAttribute('data-waiting')) {
          io.unobserve(el)
          shown.delete(el)
        }
      }
      for (const el of root.querySelectorAll('[data-waiting]')) {
        if (!shown.has(el)) {
          shown.set(el, true)
          io.observe(el)
        }
      }
      update()
    }
    watch()
    const mo = new MutationObserver(watch)
    mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-waiting'] })
    return () => {
      io.disconnect()
      mo.disconnect()
    }
  }, [list])
  const reveal = () => {
    const row = firstHidden.current
    row?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  return { count, above, reveal }
}
