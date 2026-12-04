import type { WorkspaceRow } from '@ollupi/protocol'
import { AutoTextarea, Button, Dialog, Field, Input } from '@ollupi/ui'
import { useState } from 'react'
import { linkWorkspaceRepository, renameWorkspace, updateWorkspaceInstructions, updateWorkspacePermissions } from '../../domains/workspaces'
import { useT } from '../../i18n'
import { PermissionEditor } from './PermissionEditor'

/** ollupi takes at most this many characters of a workspace's instructions. */
const MAX_INSTRUCTIONS = 20_000

/** A workspace's name, folder, instructions and permissions. The Super
 * Agent's hub is named by the app and its folder holds no project, so it
 * has only its instructions and permissions; a scratch workspace is its
 * environment's own folder, which stays, so it has those too. */
export function WorkspaceSettingsDialog({ workspace, onClose }: { workspace: WorkspaceRow; onClose(): void }) {
  const m = useT()
  const t = m.settings.permissions.workspace
  const hub = workspace.kind === 'hub'
  const own = hub || workspace.kind === 'scratch'
  const sshRepo = /^git@github\.com:([\w.-]+\/[\w.-]+)\.git$/.exec(workspace.githubUrl ?? '')
  const repositoryLink = sshRepo ? `https://github.com/${sshRepo[1]}`
    : workspace.githubUrl?.startsWith('https://github.com/') ? workspace.githubUrl : undefined
  const [githubUrl, setGitHubUrl] = useState('')
  const [linking, setLinking] = useState(false)
  const [name, setName] = useState(workspace.name)
  const [instructions, setInstructions] = useState(workspace.instructions ?? '')
  const saveInstructions = () => {
    if (instructions.trim() !== (workspace.instructions ?? '').trim()) void updateWorkspaceInstructions(workspace.id, instructions.trim())
  }
  const rename = () => {
    const next = name.trim()
    if (next && next !== workspace.name) void renameWorkspace(workspace.id, next)
  }
  const linkRepository = async () => {
    if (!githubUrl.trim() || linking) return
    setLinking(true)
    await linkWorkspaceRepository(workspace.id, githubUrl.trim())
    setLinking(false)
  }
  return (
    <Dialog title={hub ? t.hubTitle : t.title} closeLabel={m.common.close} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {!own && (
          <>
            <Field label={t.name}>
              <Input value={name} className="max-w-60" onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => e.key === 'Enter' && rename()} />
            </Field>
            {repositoryLink && (
              <div className="flex flex-col gap-1.5">
                <span className="text-ui font-medium text-fg">{m.workspaces.add.githubRepository}</span>
                <a className="break-all text-small underline text-fg-muted hover:text-fg" href={repositoryLink} target="_blank" rel="noreferrer">
                  {workspace.githubUrl}
                </a>
              </div>
            )}
            {!repositoryLink && workspace.kind === 'project' && (
              <Field label={m.workspaces.add.githubRepository}>
                <div className="flex items-center gap-2">
                  <Input
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="git@github.com:owner/repository.git"
                    value={githubUrl}
                    onChange={(e) => setGitHubUrl(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && void linkRepository()}
                  />
                  <Button size="sm" disabled={!githubUrl.trim()} loading={linking} onClick={() => void linkRepository()}>
                    {m.workspaces.add.linkRepository}
                  </Button>
                </div>
              </Field>
            )}
            {!repositoryLink && workspace.rootPath && (
              <div className="flex flex-col gap-1.5">
                <span className="text-ui font-medium text-fg">{t.folder}</span>
                <span className="selectable font-mono text-small break-all text-fg-muted">{workspace.rootPath}</span>
              </div>
            )}
          </>
        )}
        <Field label={t.instructions} hint={`${hub ? t.hubInstructionsHint : t.instructionsHint} ${t.instructionsLimit(MAX_INSTRUCTIONS)}`}>
          <AutoTextarea
            value={instructions}
            maxLength={MAX_INSTRUCTIONS}
            maxRows={10}
            placeholder={t.instructionsPlaceholder}
            onChange={(e) => setInstructions(e.target.value)}
            onBlur={saveInstructions}
          />
        </Field>
        <div className="flex flex-col gap-2">
          <h3 className="text-small font-medium text-fg-muted">{t.permissions}</h3>
          <p className="text-small text-fg-muted">{t.intro}</p>
          <PermissionEditor value={workspace.settings} inheritFrom={m.settings.permissions.fromAgent} onSave={(s) => updateWorkspacePermissions(workspace.id, s)} />
        </div>
      </div>
    </Dialog>
  )
}
