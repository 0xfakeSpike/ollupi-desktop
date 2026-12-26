import { Badge, Button, cn, Field, SectionNav, Select, Switch } from '@ollupi/ui'
import { Bell, Blocks, Bookmark, ChartColumn, Check, Cpu, EyeOff, Languages, Monitor, Palette, Plus, RotateCw, Server, Settings2, Shield, ShieldCheck, Sparkles, Trash2, UserRound, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { adminSettingsTabs, go, isAdminSettingsTab, personalSettingsTabs, type SettingsTab } from '../../domains/navigation'
import { useCatalog } from '../../domains/catalog'
import { useProfile } from '../../domains/profile'
import { NavPage } from '../common/NavPage'
import { colorSchemes, type AppInfo, type ColorScheme } from '../../../../shared/ipc'
import { setColorScheme, setTheme, themes, useAppearance, type Theme } from '../../domains/appearance'
import { clearHistory } from '../../domains/browser'
import { noticeKinds, setNotification, useNotificationPrefs } from '../../domains/notifications'
import { setRedaction, updateUserPermissions, useSettings } from '../../domains/settings'
import { useConnection } from '../../gateway/connection'
import { setLanguage, useLocale, useT, type LanguagePreference } from '../../i18n'
import { locales, systemLocale } from '../../i18n/locale'
import { desktop } from '../../platform/desktop'
import { CapabilitiesSection } from '../capabilities/CapabilitiesScreen'
import { MemorySection } from '../memory/MemoryScreen'
import { openWelcomePreview } from '../backend/BackendScreen'
import { UpdateAction, UpdateNote, UpdateProgress } from '../common/Update'
import { ModelsSection, type Editing } from './ModelsSection'
import { PermissionEditor } from './PermissionEditor'
import { ProfilesSection } from './ProfilesSection'
import { EnvironmentsSection } from './EnvironmentsSection'
import { ServersSection } from './ServersSection'
import { UsageSection } from './UsageSection'
import { POSES } from '../common/wolfArt'
import { FIELDS } from '../common/areas'
import { Emblem } from '../common/Wolf'

const sectionIcons: Record<SettingsTab, LucideIcon> = {
  profiles: UserRound, general: Settings2, servers: Server, environments: Monitor, memory: Bookmark, redaction: EyeOff,
  notifications: Bell, appearance: Palette, language: Languages, permissions: ShieldCheck,
  models: Cpu, usage: ChartColumn, capabilities: Blocks,
}

const bodies: Record<Exclude<SettingsTab, 'models'>, () => ReactNode> = {
  profiles: ProfilesSection,
  general: General,
  servers: ServersSection,
  environments: EnvironmentsSection,
  memory: MemorySection,
  language: Language,
  appearance: Appearance,
  notifications: Notifications,
  permissions: Permissions,
  redaction: Redaction,
  usage: UsageSection,
  capabilities: CapabilitiesSection,
}

/** Where a section's top counts as reached, below the top of the scroll
 * area, past the category selector in a narrow window. */
const REACHED = 72

/** Every part of the settings on one page, each under its name with a line
 * on what it is for, read by scrolling. The parts are listed on the left:
 * the one in view is marked, and a click leads to one. tab is the part the
 * page was asked to show, as a link to the settings names one. */
export function SettingsScreen({ tab }: { tab: SettingsTab }) {
  const m = useT()
  const t = m.settings.screen
  const operator = useProfile((s) => s.operator)
  const canAddProvider = useCatalog((s) => s.operator === true && !!s.list?.length)
  const [editingModel, setEditingModel] = useState<Editing>()
  const visibleTabs: SettingsTab[] = operator ? [...personalSettingsTabs, ...adminSettingsTabs] : [...personalSettingsTabs]
  const effectiveTab: SettingsTab = !operator && isAdminSettingsTab(tab) ? 'profiles' : tab
  const scroller = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState<SettingsTab>(effectiveTab)
  const toSectionItem = (id: SettingsTab) => {
    const Icon = sectionIcons[id]
    return { id, label: t.sections[id].label, icon: <Icon size={16} aria-hidden className="shrink-0" /> }
  }
  const personalSections = personalSettingsTabs.map(toSectionItem)
  const adminSections = operator ? adminSettingsTabs.map(toSectionItem) : []
  // While the page glides to a part, the parts it passes are not marked.
  const gliding = useRef(false)
  const opened = useRef(false)

  const show = useCallback((id: SettingsTab, smooth: boolean) => {
    const el = document.getElementById(sectionId(id))
    if (!el) return
    smooth = smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches
    gliding.current = smooth
    // A glide that has nowhere to go ends without a scrollend.
    if (smooth) setTimeout(() => (gliding.current = false), 1000)
    el.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'instant' })
    setCurrent(id)
  }, [])
  // The part asked for: at once when the page opens, gliding when a click
  // or a link names another while it is open.
  useEffect(() => {
    show(effectiveTab, opened.current)
    opened.current = true
  }, [effectiveTab, show])

  const select = (id: SettingsTab) => {
    if (id === effectiveTab) show(id, true)
    else go({ kind: 'settings', tab: id })
  }

  // The part in view: the last whose top has passed the top of the page, or
  // the last part once the page is scrolled to its end.
  useEffect(() => {
    const area = scroller.current
    if (!area) return
    const spy = () => {
      if (gliding.current) return
      const top = area.getBoundingClientRect().top + REACHED
      const end = area.scrollTop + area.clientHeight >= area.scrollHeight - 2
      let seen: SettingsTab = visibleTabs[0]!
      for (const id of visibleTabs) {
        const el = document.getElementById(sectionId(id))
        if (el && el.getBoundingClientRect().top <= top) seen = id
      }
      setCurrent(end ? visibleTabs[visibleTabs.length - 1]! : seen)
    }
    const settled = () => {
      gliding.current = false
      spy()
    }
    area.addEventListener('scroll', spy, { passive: true })
    area.addEventListener('scrollend', settled)
    return () => {
      area.removeEventListener('scroll', spy)
      area.removeEventListener('scrollend', settled)
    }
  }, [operator])

  return (
    <NavPage
      title={t.title}
      scrollRef={scroller}
      nav={
        <>
          <div className="hidden @3xl/page:block">
            <SectionNav<SettingsTab> label={t.title} sections={personalSections} current={current} onSelect={select} />
            {adminSections.length > 0 && (
              <div className="mt-4 border-t border-line pt-3">
                <div className="mb-1.5 flex items-center gap-1.5 px-3 text-small font-medium text-fg-subtle">
                  <Shield size={12} aria-hidden className="shrink-0" />
                  <span>{t.adminGroup}</span>
                </div>
                <SectionNav<SettingsTab> label={t.adminGroup} sections={adminSections} current={current} onSelect={select} />
              </div>
            )}
          </div>
          <Select aria-label={t.title} className="w-auto max-w-full @3xl/page:hidden" value={current} onChange={(e) => select(e.target.value as SettingsTab)}>
            {personalSections.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            {adminSections.length > 0 && (
              <optgroup label={t.adminGroup}>
                {adminSections.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </optgroup>
            )}
          </Select>
        </>
      }
    >
      <div className="flex flex-col gap-9">
        {visibleTabs.map((id) => {
          const { label, description } = t.sections[id]
          const adminOnly = isAdminSettingsTab(id)
          const body = id === 'models' ? <ModelsSection editing={editingModel} setEditing={setEditingModel} /> : bodies[id]()
          return (
            <section key={id} id={sectionId(id)} aria-labelledby={`${sectionId(id)}-title`} className="flex scroll-mt-16 flex-col gap-3 @3xl/page:scroll-mt-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <h2 id={`${sectionId(id)}-title`} className="text-display text-fg">
                      {label}
                    </h2>
                    {adminOnly && (
                      <Badge>
                        <Shield size={12} aria-hidden className="shrink-0" />
                        {t.adminOnly}
                      </Badge>
                    )}
                  </div>
                  {description && <p className="text-ui text-fg-muted">{description}</p>}
                </div>
                {id === 'models' && canAddProvider && (
                  <Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => setEditingModel({ kind: 'provider' })}>
                    {m.settings.models.addProvider}
                  </Button>
                )}
              </div>
              {body}
            </section>
          )
        })}
      </div>
    </NavPage>
  )
}

const sectionId = (id: SettingsTab) => `settings-${id}`

/** Ollupi itself, its version and the one step an update allows; then one
 * row per thing the app keeps and the button that acts on it, and the
 * connection to the server. */
function General() {
  const m = useT()
  const t = m.settings.general
  const backend = useConnection((s) => s.backend)
  const [info, setInfo] = useState<AppInfo>()
  const [restarting, setRestarting] = useState(false)
  const [visited, setVisited] = useState<number>()
  useEffect(() => void desktop.info().then(setInfo), [])
  useEffect(() => void desktop.browser.history.count().then(setVisited), [])
  return (
    <>
      {/* About Ollupi, the one place in the settings the brand speaks, with its version. */}
      <div className="flex flex-col gap-3 management-card px-5 py-4">
        <div className="flex items-center gap-4">
          <Emblem className="size-12 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="text-title text-fg">Ollupi</span>
              <span className="selectable font-mono text-small text-fg-muted">{info?.version}</span>
            </div>
            <div className="text-small text-fg-muted">{t.about}</div>
            <UpdateNote />
          </div>
          <UpdateAction />
        </div>
        <UpdateProgress />
      </div>
      <dl className="flex flex-col divide-y divide-line management-card">
        <Row
          label={t.browserHistory}
          value={visited === undefined ? '—' : t.pagesVisited(visited)}
          action={
            // Clearing removes something, so it reads as removing; it asks first.
            <Button
              size="sm"
              variant="ghost"
              className="text-danger hover:text-danger"
              icon={<Trash2 size={14} />}
              disabled={!visited}
              onClick={() => {
                if (confirm(t.clearHistoryConfirm)) void clearHistory().then((done) => done && setVisited(0))
              }}
            >
              {t.clearHistory}
            </Button>
          }
        />
        <Row
          label={t.status}
          value={
            // Ready is how it should be, so it is not coloured; only trouble is.
            <Badge tone={backend.status === 'ready' ? 'neutral' : backend.status === 'failed' ? 'danger' : 'warning'}>{t.backendStatus[backend.status]}</Badge>
          }
          action={
            <Button
              size="sm"
              icon={<RotateCw size={14} />}
              loading={restarting}
              onClick={() => {
                setRestarting(true)
                void desktop.backend.restart().finally(() => setRestarting(false))
              }}
            >
              {m.common.restartBackend}
            </Button>
          }
        />
        <Row
          label={t.welcomeGuide}
          value={t.welcomeGuideHint}
          action={
            <Button size="sm" variant="ghost" icon={<Sparkles size={14} />} onClick={openWelcomePreview}>
              {t.previewWelcome}
            </Button>
          }
        />
      </dl>
    </>
  )
}

function Row({ label, value, action }: { label: string; value: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center gap-4 px-5 py-2.5">
      <dt className="w-24 shrink-0 text-ui text-fg">{label}</dt>
      <dd className="selectable min-w-0 flex-1 truncate text-small text-fg-muted">{value}</dd>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

function Language() {
  const m = useT()
  const preference = useLocale((s) => s.preference)
  return (
    <Select
      aria-label={m.settings.screen.sections.language.label}
      className="max-w-60"
      value={preference}
      onChange={(e) => setLanguage(e.target.value as LanguagePreference)}
    >
      <option value="system">{m.common.language.system(m.common.language.names[systemLocale()])}</option>
      {locales.map((l) => (
        <option key={l} value={l}>
          {m.common.language.names[l]}
        </option>
      ))}
    </Select>
  )
}

function Notifications() {
  const t = useT().notifications.settings
  const prefs = useNotificationPrefs()
  return (
    <div className="management-card px-5 py-4">
      <div className="flex flex-col divide-y divide-line">
        {noticeKinds.map((kind) => (
          <div key={kind} className="flex items-center gap-4 py-2.5 first:pt-0 last:pb-0">
            <span className="min-w-0 flex-1 text-ui text-fg">{t.kinds[kind]}</span>
            <Switch label={t.kinds[kind]} checked={prefs[kind]} onChange={(on) => setNotification(kind, on)} />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Off until ollupi's setting is read, so it never shows a guess. */
function Redaction() {
  const t = useT().settings.general
  const settings = useSettings((s) => s.settings)
  return (
    <div className="flex items-center gap-4 management-card px-5 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-ui text-fg">{t.redactionSwitch}</div>
        <div className="text-small text-fg-muted">{t.redactionNote}</div>
      </div>
      <Switch label={t.redactionSwitch} checked={settings?.redaction ?? false} disabled={!settings} onChange={(on) => void setRedaction(on)} />
    </div>
  )
}

/** The permissions every conversation starts from; a workspace and a
 * conversation add their own above them. */
function Permissions() {
  const m = useT()
  const settings = useSettings((s) => s.settings)
  if (!settings) return null
  return <PermissionEditor value={settings.permissions} inheritFrom={m.settings.permissions.fromOllupi} onSave={updateUserPermissions} />
}

function Appearance() {
  const { scheme } = useAppearance()
  const t = useT().common.appearance
  return (
    <div className="flex flex-col gap-5">
      <ThemeChoice />
      <Field label={t.scheme}>
        <Select className="max-w-60" value={scheme} onChange={(e) => setColorScheme(e.target.value as ColorScheme)}>
          {colorSchemes.map((s) => (
            <option key={s} value={s}>
              {t.schemes[s]}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  )
}

/** The themes side by side, each shown as itself in miniature. Arrow keys
 * move between them, as in any radio group. */
function ThemeChoice() {
  const { theme } = useAppearance()
  const t = useT().common.appearance
  const label = useId()
  const group = useRef<HTMLDivElement>(null)
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (themes.indexOf(theme) + step + themes.length) % themes.length
    setTheme(themes[next]!)
    group.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span id={label} className="text-ui font-medium text-fg">
        {t.theme}
      </span>
      <div ref={group} role="radiogroup" aria-labelledby={label} onKeyDown={onKeyDown} className="grid grid-cols-3 gap-3">
        {themes.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={theme === k}
            tabIndex={theme === k ? 0 : -1}
            onClick={() => setTheme(k)}
            className={cn(
              'flex flex-col gap-2.5 rounded-2xl p-1.5 text-left transition-colors duration-100 ease-standard focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
              theme === k ? 'bg-selected' : 'hover:bg-hover',
            )}
          >
            <ThemePreview theme={k} />
            <span className="flex flex-col gap-0.5 px-2 pb-1.5">
              <span className="flex items-center gap-1.5 text-ui font-medium text-fg">
                {t.themes[k].name}
                {theme === k && <Check size={14} className="text-ink" aria-hidden />}
              </span>
              <span className="text-small text-fg-muted">{t.themes[k].description}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** A brand specimen printed in the theme's actual ink and workspace colours. */
function ThemePreview({ theme }: { theme: Theme }) {
  const names = useT().common.appearance.themes
  return (
    <span data-theme={theme} aria-hidden className="ground-wash flex h-28 w-full flex-col overflow-hidden rounded-lg bg-ground text-ink ring-1 ring-line">
      <span className="relative flex min-h-0 flex-1 items-end overflow-hidden p-2.5">
        <span className="relative z-1 max-w-2/3 text-ui leading-tight font-semibold">{names[theme].name}</span>
        <svg viewBox="0 0 100 100" fill="currentColor" className="absolute right-0 bottom-0 h-auto max-h-4/5 w-2/5 [--cut:var(--ol-ground)]"
          dangerouslySetInnerHTML={{ __html: POSES.sit }} />
      </span>
      <span className="flex h-3">{FIELDS.map((field) => <span key={field} className={cn('flex-1', field)} />)}</span>
    </span>
  )
}
