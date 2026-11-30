// Adds a workspace: a folder of an environment's machine, chosen by
// browsing that machine through ollupi, wherever it is.

import { Button, Dialog, Field, Input, Select } from '@ollupi/ui'
import { useState } from 'react'
import { defaultEnvironment, environmentName, useEnvironments } from '../../domains/environments'
import { addWorkspaceAt, useAddingWorkspace } from '../../domains/workspaces'
import { useT } from '../../i18n'
import { FolderBrowser } from './FolderBrowser'

export function AddWorkspaceDialog() {
  const open = useAddingWorkspace((s) => s.open)
  return open ? <Adding onClose={() => useAddingWorkspace.setState({ open: false })} /> : null
}

function Adding({ onClose }: { onClose(): void }) {
  const m = useT()
  const t = m.workspaces.add
  const environments = useEnvironments((s) => s.list)
  const [environmentId, setEnvironmentId] = useState(() => defaultEnvironment(environments)?.id)
  const [at, setAt] = useState<string>()
  const [githubUrl, setGitHubUrl] = useState('')
  const [adding, setAdding] = useState(false)
  const environment = environments.find((env) => env.id === environmentId) ?? defaultEnvironment(environments)
  // The Mac runner exposes one configured root and does not list directories.
  const fixedRoot = environment?.provider === 'mac' ? '/workspace' : undefined
  const path = fixedRoot ?? at
  const add = async () => {
    if (!path || !githubUrl.trim()) return
    setAdding(true)
    await addWorkspaceAt(environment?.id, path, githubUrl.trim())
    setAdding(false)
  }
  return (
    <Dialog
      title={t.title}
      description={t.description}
      closeLabel={m.common.close}
      onClose={onClose}
      wide
      footer={
        <>
          <Button size="lg" onClick={onClose}>
            {m.common.cancel}
          </Button>
          <Button size="lg" variant="primary" disabled={!path || !githubUrl.trim()} loading={adding} onClick={() => void add()}>
            {t.add}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {environments.length > 1 && (
          <Field label={t.environment}>
            <Select value={environment?.id} onChange={(e) => {
              setAt(undefined)
              setEnvironmentId(e.target.value)
            }}>
              {environments.map((env) => (
                <option key={env.id} value={env.id}>
                  {environmentName(env)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {fixedRoot ? (
          <Field label={m.workspaces.browser.path}>
            <Input value={fixedRoot} readOnly />
          </Field>
        ) : (
          <FolderBrowser key={environment?.id} environmentId={environment?.id} onAt={setAt} />
        )}
        <Field label={t.githubRepository}>
          <Input
            autoCapitalize="none"
            spellCheck={false}
            required
            placeholder="git@github.com:owner/repository.git"
            value={githubUrl}
            onChange={(e) => setGitHubUrl(e.target.value)}
          />
        </Field>
      </div>
    </Dialog>
  )
}
