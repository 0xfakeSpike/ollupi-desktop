// Things to start with, under the greeting of a new conversation, so the box
// is not the only way in (PRODUCT.md principle 0). Each comes from what the
// person really has: the folder they chose, a skill they installed, the
// projects the Super Agent hands work to, and what Ollupi itself does unasked
// (scheduled tasks, the browser, memory). A card writes its words into the
// empty box to be finished or changed; nothing is sent. They show only while
// the box is empty.

import { ArrowUpLeft, Paperclip } from 'lucide-react'
import { useRef, useState } from 'react'
import { addDraftFiles, suggestDraft, useDraft } from '../../domains/drafts'
import { mainSkills, useSkills } from '../../domains/skills'
import { activeWorkspaces, useWorkspaces } from '../../domains/workspaces'
import { useT } from '../../i18n'
import { workspaceCaption, workspaceSource } from '../../i18n/format'
import { cn } from '@ollupi/ui'
import { areaFields } from '../common/areas'
import { useAreaClass } from '../common/useAreaClass'

interface Suggestion {
  key: string
  /** Where it comes from, said small above it. */
  source: string
  /** The dot before the source: a workspace's area colour, or an area hue. */
  dot: string
  /** What the card says. */
  text: string
  /** What it writes into the box. */
  start: string
}

/** A skill's description up to its first sentence: the rest is for the agent. */
const firstSentence = (s: string) => s.split(/(?<=[。.!！?？])\s*|\n/)[0]?.trim() ?? s

export function Suggestions({ draftKey, workspace, hub }: { draftKey: string; workspace: { id: string; name: string } | undefined; hub?: boolean }) {
  const area = useAreaClass(workspace?.id)
  const m = useT()
  const t = m.conversation.draft.suggest
  const draft = useDraft(draftKey)
  const file = useRef<HTMLInputElement>(null)
  // One skill the main agent has, which a new conversation runs as, chosen
  // once for this visit.
  const [pick] = useState(Math.random)
  const usable = mainSkills(useSkills((x) => x.list) ?? [])
  const skill = usable[Math.floor(pick * usable.length)]
  // The Super Agent's own work is handing things to the projects, so its
  // cards name the projects it really has.
  const list = useWorkspaces((s) => s.list)
  const projects = activeWorkspaces(list).filter((w) => w.kind === 'project').slice(0, 2)
  const fields = areaFields(list)

  if (draft.text.trim() || draft.attachments.length) return null
  const cards: Suggestion[] = hub
    ? [
        { key: 'hub', source: t.hubSource, dot: 'bg-area-1', text: t.hub, start: t.hubStart },
        ...projects.map((w): Suggestion => ({
          key: `project-${w.id}`,
          source: workspaceSource(m, w),
          dot: fields.get(w.id) ?? 'bg-area-1',
          text: t.project(w.name),
          start: t.projectStart(workspaceCaption(m, w)),
        })),
        { key: 'memory', source: t.memorySource, dot: 'bg-area-5', text: t.memory, start: t.memoryStart },
      ].slice(0, 4)
    : [
        workspace
          ? { key: 'folder', source: t.folderSource, dot: area ?? '', text: t.folder, start: t.folderStart(workspace.name) }
          : { key: 'file', source: t.fileSource, dot: 'bg-area-2', text: t.file, start: t.fileStart },
        ...(skill ? [{ key: 'skill', source: t.skillSource(skill.name), dot: 'bg-area-3', text: firstSentence(skill.description), start: t.skillStart(skill.name) }] : []),
        { key: 'cron', source: t.cronSource, dot: 'bg-area-1', text: t.cron, start: t.cron },
        { key: 'browser', source: t.browserSource, dot: 'bg-area-4', text: t.browser, start: t.browserStart },
        { key: 'memory', source: t.memorySource, dot: 'bg-area-5', text: t.memory, start: t.memoryStart },
      ].slice(0, 4)

  return (
    <ul aria-label={t.label} className="mt-6 grid w-full max-w-thread grid-cols-2 gap-3 px-0 @3xl/draft:px-6 @3xl/draft:grid-cols-4">
      {/* A narrow screen shows two, in one row, so the box stays in view. */}
      {cards.map((c, i) => (
        <li key={c.key} className={cn(i >= 2 && 'hidden @3xl/draft:block')}>
          <button
            type="button"
            onClick={() => c.key === 'file' ? file.current?.click() : suggestDraft(draftKey, c.start)}
            className="group flex h-full min-h-26 w-full cursor-pointer flex-col gap-2 rounded-2xl bg-surface/85 px-4 pt-3.5 pb-3 text-left transition duration-160 ease-standard hover:-translate-y-0.5 hover:bg-raised hover:shadow-sm focus-visible:ring-3 focus-visible:ring-focus focus-visible:outline-none motion-reduce:hover:translate-y-0"
          >
            <span className="flex w-full min-w-0 items-center gap-1.5 text-small font-medium text-fg-muted">
              <span aria-hidden className={cn('size-2 shrink-0 rounded-full', c.dot)} />
              <span className="truncate">{c.source}</span>
              {c.key === 'file'
                ? <Paperclip size={13} className="ml-auto shrink-0 text-fg-muted" aria-hidden />
                : <ArrowUpLeft size={14} className="ml-auto shrink-0 text-ink opacity-40 transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />}
            </span>
            <span className="line-clamp-3 text-ui font-medium text-balance text-fg">{c.text}</span>
          </button>
          {c.key === 'file' && (
            <input
              ref={file}
              type="file"
              hidden
              onChange={(e) => {
                const files = e.currentTarget.files
                if (!files?.length) return
                addDraftFiles(draftKey, files)
                suggestDraft(draftKey, c.start)
              }}
            />
          )}
        </li>
      ))}
    </ul>
  )
}
