import { Button, Dialog, Field, Input, Tabs } from '@ollupi/ui'
import { useEffect, useState } from 'react'
import { useLocalFolderEnvironmentId } from '../../domains/environments'
import { createWorkspace, useAddingWorkspace } from '../../domains/workspaces'
import { run } from '../../gateway/run'
import { useT } from '../../i18n'
import { activeServerIsManaged, desktop } from '../../platform/desktop'

export function AddWorkspaceDialog() {
  const open = useAddingWorkspace((s) => s.open)
  return open ? <Adding onClose={() => useAddingWorkspace.setState({ open: false })} /> : null
}

function Adding({ onClose }: { onClose(): void }) {
  const m = useT()
  const t = m.workspaces.add
  const [mode, setMode] = useState<'repository' | 'folder'>('repository')
  const [githubUrl, setGitHubUrl] = useState('')
  const [path, setPath] = useState('')
  const [busy, setBusy] = useState(false)
  const [managed, setManaged] = useState<boolean>()
  const environmentId = useLocalFolderEnvironmentId()
  useEffect(() => {
    let live = true
    void activeServerIsManaged().catch(() => false).then((value) => { if (live) setManaged(value) })
    return () => { live = false }
  }, [])
  const canChooseFolder = managed && !!environmentId
  const chooseFolder = async () => {
    setBusy(true)
    const selected = await run((e) => e.workspace.add, () => desktop.local.chooseWorkspaceFolder())
    if (selected) setPath(selected)
    setBusy(false)
  }
  const source = mode === 'repository'
    ? githubUrl.trim() && { githubUrl: githubUrl.trim() }
    : canChooseFolder && environmentId && path && { environmentId, path }
  const add = async () => {
    if (!source || busy) return
    setBusy(true)
    await createWorkspace(source)
    setBusy(false)
  }
  return (
    <Dialog
      title={t.title}
      closeLabel={m.common.close}
      onClose={onClose}
      footer={
        <>
          <Button size="lg" onClick={onClose}>{m.common.cancel}</Button>
          <Button size="lg" variant="primary" disabled={!source || busy} onClick={() => void add()}>{t.add}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Tabs<typeof mode> value={mode} onChange={setMode} label={t.source} tabs={[
          { id: 'repository', label: t.repository },
          { id: 'folder', label: t.localFolder },
        ]} />
        <div id={`panel-${mode}`} role="tabpanel" aria-labelledby={`tab-${mode}`}>
          {mode === 'repository' ? (
            <Field label={t.githubRepository} hint={t.description}>
              <Input autoCapitalize="none" spellCheck={false} required placeholder="git@github.com:owner/repository.git"
                value={githubUrl} onChange={(e) => setGitHubUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void add()} />
            </Field>
          ) : (
            <div className="flex flex-col items-start gap-2">
              <p className="text-ui text-fg-muted">{t.localHint}</p>
              <Button disabled={!canChooseFolder || busy} onClick={() => void chooseFolder()}>{t.chooseFolder}</Button>
              {path && <span className="selectable break-all font-mono text-small text-fg">{path}</span>}
              {managed !== undefined && !canChooseFolder && <p className="text-small text-fg-muted">{t.localUnavailable}</p>}
            </div>
          )}
        </div>
      </div>
    </Dialog>
  )
}
