// The platform's screens, each one thing: the models every profile runs on
// and the tokens they used. The operator sets the models; a profile without
// the operator's rights sees them and picks among them (ModelsSection).

import { Button } from '@ollupi/ui'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useCatalog } from '../../domains/catalog'
import { useT } from '../../i18n'
import { Page } from '../common/Page'
import { ModelsSection, type Editing } from './ModelsSection'
import { UsageSection } from './UsageSection'

export function ModelsScreen() {
  const m = useT()
  const t = m.settings.screen.sections.models
  const [editing, setEditing] = useState<Editing>()
  const canAdd = useCatalog((s) => s.operator === true && !!s.list?.length)
  const add = canAdd && (
    <Button variant="primary" icon={<Plus size={14} />} onClick={() => setEditing({ kind: 'provider' })}>
      {m.settings.models.addProvider}
    </Button>
  )
  return (
    <Page title={t.label} description={t.description} actions={add}>
      <ModelsSection editing={editing} setEditing={setEditing} />
    </Page>
  )
}

export function UsageScreen() {
  const t = useT().settings.screen.sections.usage
  return (
    <Page title={t.label}>
      <UsageSection />
    </Page>
  )
}
