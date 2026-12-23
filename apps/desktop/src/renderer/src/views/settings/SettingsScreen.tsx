import { Badge, Button, cn, Field, Select, Switch } from '@ollupi/ui'
import { Bell, Check, EyeOff, Languages, Laptop, Palette, RotateCw, Server, Shield, SlidersHorizontal, Trash2, User, type LucideIcon } from 'lucide-react'
import { Activity, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { go, settingsTabs, type SettingsTab } from '../../domains/navigation'
import { NavPage } from '../common/NavPage'
import { colorSchemes, type AppInfo, type ColorScheme } from '../../../../shared/ipc'
import { setColorScheme, setTheme, themes, useAppearance, type Theme } from '../../domains/appearance'
import { clearHistory } from '../../domains/browser'
import { noticeKinds, setNotification, useNotificationPrefs } from '../../domains/notifications'
import { profileName, useProfile } from '../../domains/profile'
import { setRedaction, updateUserPermissions, useSettings } from '../../domains/settings'
import { useConnection } from '../../gateway/connection'
import { setLanguage, useLocale, useT, type LanguagePreference } from '../../i18n'
import { locales, systemLocale } from '../../i18n/locale'
import { desktop } from '../../platform/desktop'
import { UpdateAction, UpdateNote, UpdateProgress } from '../common/Update'
import { PermissionEditor } from './PermissionEditor'
import { ProfilesSection } from './ProfilesSection'
import { EnvironmentsSection } from './EnvironmentsSection'
import { ServersSection } from './ServersSection'
import { Emblem } from '../common/Wolf'

const sections: Record<SettingsTab, { Body: () => ReactNode; Icon: LucideIcon }> = {
  profiles: { Body: ProfilesSection, Icon: User },
  general: { Body: General, Icon: SlidersHorizontal },
  servers: { Body: ServersSection, Icon: Server },
  environments: { Body: EnvironmentsSection, Icon: Laptop },
  redaction: { Body: Redaction, Icon: EyeOff },
  notifications: { Body: Notifications, Icon: Bell },
  appearance: { Body: Appearance, Icon: Palette },
  language: { Body: Language, Icon: Languages },
  permissions: { Body: Permissions, Icon: Shield },
}

export function SettingsScreen({ tab }: { tab: SettingsTab }) {
  const m = useT()
  const t = m.settings.screen
  const profile = useProfile((s) => s.list.find((p) => p.id === s.current))
  const { label, description } = t.sections[tab]
  return (
    <NavPage
      title={t.title}
      description={profile && t.currentProfile(profileName(profile, m.shell.profiles.unnamed))}
      nav={
        <div className="grid grid-cols-2 gap-1 @md/page:grid-cols-3 @3xl/page:flex @3xl/page:flex-col">
          {settingsTabs.map((id) => {
            const { Icon } = sections[id]
            const name = t.sections[id].label
            return (
              <button
                key={id}
                type="button"
                aria-current={id === tab ? 'page' : undefined}
                onClick={() => go({ kind: 'settings', tab: id })}
                className={cn(
                  'flex min-h-9 min-w-0 items-center gap-2 rounded-lg px-2 text-left text-ui transition-colors focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none @3xl/page:gap-2.5 @3xl/page:px-3',
                  id === tab ? 'bg-selected font-semibold text-fg' : 'text-fg-muted hover:bg-hover hover:text-fg',
                )}
              >
                <Icon size={15} aria-hidden className="shrink-0 text-fg-muted" />
                <span className="truncate" title={name}>{name}</span>
              </button>
            )
          })}
        </div>
      }
      panel={{ id: `settings-${tab}`, role: 'region', 'aria-labelledby': 'settings-section-title' }}
    >
      <div className="flex flex-col gap-1.5 @3xl/page:pt-1">
        <h2 id="settings-section-title" className="text-title text-fg">{label}</h2>
        {description && <p className="text-ui text-fg-muted">{description}</p>}
      </div>
      {/* Keep edits in progress when the user checks another section. */}
      {settingsTabs.map((id) => {
        const { Body } = sections[id]
        return (
          <Activity key={id} mode={tab === id ? 'visible' : 'hidden'}>
            <Body />
          </Activity>
        )
      })}
    </NavPage>
  )
}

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
      <div className="flex flex-col gap-3 rounded-xl bg-surface px-4 py-4">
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
      <dl className="flex flex-col divide-y divide-line">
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
      </dl>
    </>
  )
}

function Row({ label, value, action }: { label: string; value: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center gap-4 py-2.5">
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
    <div className="flex flex-col divide-y divide-line">
      {noticeKinds.map((kind) => (
        <div key={kind} className="flex min-h-12 items-center gap-4">
          <span className="min-w-0 flex-1 text-ui text-fg">{t.kinds[kind]}</span>
          <Switch label={t.kinds[kind]} checked={prefs[kind]} onChange={(on) => setNotification(kind, on)} />
        </div>
      ))}
    </div>
  )
}

/** Off until ollupi's setting is read, so it never shows a guess. */
function Redaction() {
  const t = useT().settings.general
  const settings = useSettings((s) => s.settings)
  return (
    <div className="flex items-center gap-4 border-t border-line py-3">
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
    <div className="@container flex flex-col gap-1.5">
      <span id={label} className="text-ui font-medium text-fg">
        {t.theme}
      </span>
      <div ref={group} role="radiogroup" aria-labelledby={label} onKeyDown={onKeyDown} className="grid grid-cols-2 gap-3 @xl:grid-cols-4">
        {themes.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={theme === k}
            tabIndex={theme === k ? 0 : -1}
            onClick={() => setTheme(k)}
            className={cn(
              'flex flex-col gap-2.5 rounded-xl p-1.5 text-left transition-colors duration-100 ease-standard focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none',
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

/** The sidebar, conversation and composer in the theme's own colours. */
function ThemePreview({ theme }: { theme: Theme }) {
  return (
    <span data-theme={theme} aria-hidden className="flex h-24 w-full overflow-hidden rounded-lg border border-line bg-canvas">
      <span className="flex w-1/3 flex-col gap-1.5 border-r border-line bg-ground px-1.5 pt-3">
        <span className="h-1 w-2/3 rounded-sm bg-fg-muted" />
        <span className="h-2 rounded-sm bg-selected" />
        <span className="h-1 w-4/5 rounded-sm bg-fg-subtle/60" />
      </span>
      <span className="flex flex-1 flex-col gap-1.5 px-2 py-2.5">
        <span className="h-3 w-3/4 self-end rounded-md bg-surface" />
        <span className="h-1 w-4/5 rounded-sm bg-fg" />
        <span className="h-1 w-1/2 rounded-sm bg-fg-muted" />
        <span className="mt-auto flex justify-end rounded-md border border-line p-1">
          <span className="size-2 rounded-full bg-send" />
        </span>
      </span>
    </span>
  )
}
