// Things to start with, under the greeting of a new conversation, so the box
// is not the only way in (PRODUCT.md principle 0). Each comes from what the
// person really has: the folder they chose, a skill they installed, the
// projects the Super Agent hands work to, and what Ollupi itself does unasked
// (scheduled tasks, the browser, memory). A card writes its words into the
// empty box to be finished or changed; nothing is sent. They show only while
// the box is empty.

import { useState } from 'react'
import { NEW_CONVERSATION, suggestDraft, useDraft } from '../../domains/drafts'
import { mainSkills, useSkills } from '../../domains/skills'
import { activeWorkspaces, useWorkspaces } from '../../domains/workspaces'
import { useT } from '../../i18n'
import { ChevronDown } from 'lucide-react'

interface Suggestion {
  key: string
  /** Where it comes from, said small above it. */
  source: string
  /** What the card says. */
  text: string
  /** What it writes into the box. */
  start: string
}

/** A skill's description up to its first sentence: the rest is for the agent. */
const firstSentence = (s: string) => s.split(/(?<=[。.!！?？])\s*|\n/)[0]?.trim() ?? s

export function Suggestions({ workspace, hub }: { workspace: { id: string; name: string } | undefined; hub?: boolean }) {
  const t = useT().conversation.draft.suggest
  const draft = useDraft(NEW_CONVERSATION)
  // One skill the main agent has, which a new conversation runs as, chosen
  // once for this visit.
  const [pick] = useState(Math.random)
  const usable = mainSkills(useSkills((x) => x.list) ?? [])
  const skill = usable[Math.floor(pick * usable.length)]
  // The Super Agent's own work is handing things to the projects, so its
  // cards name the projects it really has.
  const list = useWorkspaces((s) => s.list)
  const projects = activeWorkspaces(list).filter((w) => w.kind === 'project').slice(0, 2)

  if (draft.text.trim() || draft.attachments.length) return null
  const cards: Suggestion[] = hub
    ? [
        { key: 'hub', source: t.hubSource, text: t.hub, start: t.hubStart },
        ...projects.map((w): Suggestion => ({ key: `project-${w.id}`, source: t.projectSource(w.name), text: t.project(w.name), start: t.projectStart(w.name) })),
        { key: 'memory', source: t.memorySource, text: t.memory, start: t.memoryStart },
      ].slice(0, 4)
    : [
        ...(workspace ? [{ key: 'folder', source: t.folderSource, text: t.folder(workspace.name), start: t.folder(workspace.name) }] : []),
        ...(skill ? [{ key: 'skill', source: t.skillSource(skill.name), text: firstSentence(skill.description), start: t.skillStart(skill.name) }] : []),
        { key: 'cron', source: t.cronSource, text: t.cron, start: t.cron },
        { key: 'browser', source: t.browserSource, text: t.browser, start: t.browserStart },
        { key: 'memory', source: t.memorySource, text: t.memory, start: t.memoryStart },
      ].slice(0, 4)

  return (
    <details className="group w-full max-w-thread px-6 text-small text-fg-muted">
      <summary className="mx-auto flex w-fit cursor-pointer list-none items-center gap-1 rounded-md px-2 py-1 hover:bg-hover hover:text-fg">
        {t.label}
        <ChevronDown size={12} className="group-open:rotate-180" />
      </summary>
      <ul className="mt-2 grid gap-1 @xl/column:grid-cols-2">
        {cards.map((c) => (
          <li key={c.key} className="min-w-0">
            <button
              type="button"
              onClick={() => suggestDraft(NEW_CONVERSATION, c.start)}
              className="flex w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-hover focus-visible:ring-2 focus-visible:ring-focus"
            >
              <span className="max-w-full truncate text-small text-fg-subtle">{c.source}</span>
              <span className="line-clamp-2 text-ui text-fg">{c.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}
