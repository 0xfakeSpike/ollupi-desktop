import { Button, Dialog, Field, Input } from '@ollupi/ui'
import { useState } from 'react'
import { addRepositoryWorkspace, useAddingWorkspace } from '../../domains/workspaces'
import { useT } from '../../i18n'

export function AddWorkspaceDialog() {
  const open = useAddingWorkspace((s) => s.open)
  return open ? <Adding onClose={() => useAddingWorkspace.setState({ open: false })} /> : null
}

function Adding({ onClose }: { onClose(): void }) {
  const m = useT()
  const t = m.workspaces.add
  const [githubUrl, setGitHubUrl] = useState('')
  const [adding, setAdding] = useState(false)
  const add = async () => {
    if (!githubUrl.trim()) return
    setAdding(true)
    await addRepositoryWorkspace(githubUrl.trim())
    setAdding(false)
  }
  return (
    <Dialog
      title={t.title}
      description={t.description}
      closeLabel={m.common.close}
      onClose={onClose}
      footer={
        <>
          <Button size="lg" onClick={onClose}>
            {m.common.cancel}
          </Button>
          <Button size="lg" variant="primary" disabled={!githubUrl.trim()} loading={adding} onClick={() => void add()}>
            {t.add}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t.githubRepository}>
          <Input
            autoCapitalize="none"
            spellCheck={false}
            required
            placeholder="git@github.com:owner/repository.git"
            value={githubUrl}
            onChange={(e) => setGitHubUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !adding && void add()}
          />
        </Field>
      </div>
    </Dialog>
  )
}
