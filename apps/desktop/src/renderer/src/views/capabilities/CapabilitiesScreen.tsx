// What the agents can do, in one place: their skills, the MCP servers that
// give them tools, and the tools they have built in. Each agent has its
// own: ollupi gives a skill to the agents chosen for it, and a role keeps
// the tools of some providers only, so each tab lists them agent by agent.

import { Button, Tabs } from '@ollupi/ui'
import { useState } from 'react'
import { useToolCatalog } from '../../domains/mcp'
import { go, type CapabilityTab } from '../../domains/navigation'
import { useT } from '../../i18n'
import { NavPage } from '../common/NavPage'
import { McpSection } from './McpSection'
import { SkillsSection } from './SkillsSection'
import { ToolsSection } from './ToolsSection'

const tabIds: CapabilityTab[] = ['skills', 'mcp', 'tools']

export function CapabilitiesScreen({ tab }: { tab: CapabilityTab }) {
  const t = useT().capabilities
  const tabs = tabIds.map((id) => ({ id, label: t.tabs[id].label }))
  return (
    <NavPage
      title={t.title}
      nav={<Tabs<CapabilityTab> label={t.title} orientation="auto" tabs={tabs} value={tab} onChange={(id) => go({ kind: 'capabilities', tab: id })} />}
      panel={{ role: 'tabpanel', id: `panel-${tab}`, 'aria-labelledby': `tab-${tab}` }}
    >
      <p className="text-ui text-fg-muted">{t.tabs[tab].description}</p>
      {tab === 'skills' ? <SkillsSection /> : <CatalogTab tab={tab} />}
    </NavPage>
  )
}

/** Inline capabilities switcher for Settings. */
export function CapabilitiesSection() {
  const t = useT().capabilities
  const [tab, setTab] = useState<CapabilityTab>('skills')
  const tabs = tabIds.map((id) => ({ id, label: t.tabs[id].label }))
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto">
        <Tabs<CapabilityTab> label={t.title} orientation="horizontal" tabs={tabs} value={tab} onChange={setTab} />
      </div>
      <div role="tabpanel" id={`settings-cap-panel-${tab}`} aria-labelledby={`tab-${tab}`} className="flex flex-col gap-3">
        <p className="text-ui text-fg-muted">{t.tabs[tab].description}</p>
        {tab === 'skills' ? <SkillsSection /> : <CatalogTab tab={tab} />}
      </div>
    </div>
  )
}

function CatalogTab({ tab }: { tab: 'mcp' | 'tools' }) {
  const { catalog, refresh } = useToolCatalog()
  const t = useT()
  if (!catalog) return <Button variant="ghost" onClick={refresh}>{t.settings.mcp.refreshStatus}</Button>
  return tab === 'mcp' ? <McpSection {...catalog} refresh={refresh} /> : <ToolsSection {...catalog} />
}
