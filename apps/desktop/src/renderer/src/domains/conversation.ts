// Conversations: the loaded timeline of each opened thread, kept live from
// the thread's, turns' and items' changes, and the user's intents on them
// (start a thread, send, steer, queue, interrupt, page back). What is loaded
// stays while the window is away: the connection's end only marks it stale,
// and a stale timeline shows what it has until its latest page is read
// again, so a dropped socket does not empty the screen.

import { ConnectionClosedError, RequestTimeoutError, errorMessage, RpcError, type OllupiClient } from '@ollupi/client'
import {
  activeTurn,
  applyEvent,
  emptyTimeline,
  oldestSeq,
  prependPage,
  refreshFromPage,
  removeThread,
  timelineFromPage,
  titleFromMessage,
  upsertThread,
  type Timeline,
  type TimelineEvent,
  type TimelineEventName,
} from '@ollupi/core'
import { PROTOCOL_SHA256, ErrorCode, type ItemRow, type PermissionSettings, type ThreadPageResult, type UserInput } from '@ollupi/protocol'
import { create } from 'zustand'
import { DRAFT_BROWSER } from '../../../shared/ipc'
import { gateway, useConnection } from '../gateway/connection'
import type { Domain } from '../gateway/domain'
import { run } from '../gateway/run'
import { t } from '../i18n'
import { clearAttachments, attachmentFile, withMessageInput } from './attachments'
import { reopenDraft, workspaceDraft } from './drafts'
import { chooseModel, focusItem, go, handOverPanel, modelSent, openThreadId, useNavigation } from './navigation'
import { notify } from './notices'
import { rememberOutcome } from './threadOutcomes'
import { useThreads } from './threads'
import { desktop } from '../platform/desktop'

/** Items per page; the gateway also cuts a page at about 4 MB and then
 * reports hasMore. */
const PAGE_SIZE = 100
/** A page that has not come in this long is no longer waited for; it may
 * still be on its way, and is passed over when it comes. */
const READ_TIMEOUT_MS = 60_000

interface ConversationStore {
  byThread: Record<string, Timeline>
  /** The threads being read now: the screen says so where the timeline goes. */
  loading: Record<string, true>
  /** Why a thread could not be read: the screen says so and offers a retry. */
  errors: Record<string, string>
}

const useTimelines = create<ConversationStore>()(() => ({ byThread: {}, loading: {}, errors: {} }))

/** Threads whose timeline may have missed changes while the gateway was
 * away. One shows what it has until its latest page arrives. */
const stale = new Set<string>()

/** The read in flight for each thread, so two opens of one thread ask once. */
const reading = new Map<string, Promise<void>>()

/** Notifications for a thread nobody opened are dropped: opening it reads
 * the current state. */
function update(threadId: string, fn: (t: Timeline) => Timeline): void {
  useTimelines.setState((s) => {
    const t = s.byThread[threadId]
    return t ? { byThread: { ...s.byThread, [threadId]: fn(t) } } : s
  })
}

function store(threadId: string, t: Timeline): void {
  useTimelines.setState((s) => ({ byThread: { ...s.byThread, [threadId]: t } }))
}

function setLoading(threadId: string, on: boolean): void {
  useTimelines.setState((s) => {
    if (!!s.loading[threadId] === on) return s
    const loading = { ...s.loading }
    if (on) loading[threadId] = true
    else delete loading[threadId]
    return { loading }
  })
}

function setError(threadId: string, error: string | undefined): void {
  useTimelines.setState((s) => {
    if ((s.errors[threadId] ?? undefined) === error) return s
    const errors = { ...s.errors }
    if (error) errors[threadId] = error
    else delete errors[threadId]
    return { errors }
  })
}

/** The thread is no longer in ollupi (deleted, or gone while this window
 * was away): it leaves the list, and the screen goes to a new conversation. */
function gone(threadId: string): void {
  stale.delete(threadId)
  useTimelines.setState((s) => {
    if (!(threadId in s.byThread)) return s
    const { [threadId]: _, ...rest } = s.byThread
    return { byThread: rest }
  })
  useThreads.setState((s) => ({ list: removeThread(s.list, threadId) }))
  if (openThreadId() === threadId) go({ kind: 'draft', workspaceId: undefined })
}

const TIMELINE_EVENTS: TimelineEventName[] = ['thread/changed', 'turn/changed', 'item/changed', 'item/delta']

/** Reads a thread's latest page with what changed in it while the page was
 * on its way, which the page does not have: nothing holds the thread until
 * the page arrives, so those changes found no timeline to go to. replay
 * applies them to the timeline made from the page, and gives undefined
 * when one of them deleted the thread. */
async function resume(client: OllupiClient, threadId: string): Promise<{ page: ThreadPageResult; replay: (t: Timeline) => Timeline | undefined }> {
  const { result: page, newer } = await client.snapshot('thread/resume', { threadId, limit: PAGE_SIZE }, TIMELINE_EVENTS)
  const mine = newer.filter((e) => e.params.threadId === threadId)
  const replay = (t: Timeline) => {
    if (mine.some((e) => e.method === 'thread/changed' && !e.params.thread)) return undefined
    return mine.reduce((acc, e) => applyEvent(acc, e), t)
  }
  return { page, replay }
}

/** Reads a thread into its timeline: one read at a time, none for a thread
 * already held and not stale, and always one when again. The screen says it
 * is loading, and a failure is kept for it to show; a thread held already
 * stays on screen. */
function readThread(threadId: string, again = false): Promise<void> {
  const running = reading.get(threadId)
  if (running) return running
  if (!again && !stale.has(threadId) && useTimelines.getState().byThread[threadId]) return Promise.resolve()
  const read = load(threadId).finally(() => reading.delete(threadId))
  reading.set(threadId, read)
  return read
}

async function load(threadId: string): Promise<void> {
  const before = useTimelines.getState().byThread[threadId]
  setLoading(threadId, true)
  setError(threadId, undefined)
  try {
    const { page, replay } = await resume(gateway(), threadId)
    const t = replay(before ? refreshFromPage(before, page) : timelineFromPage(page))
    if (!t) {
      gone(threadId)
      return
    }
    stale.delete(threadId)
    store(threadId, t)
    const lastReply = t.turns.findLast((turn) => turn.completedAt && turn.completedAt === t.thread.repliedAt)
    if (lastReply) rememberOutcome(lastReply)
    // The row the page carries is the newest the list can know of this
    // thread: one read again after a reconnect may have changed while away.
    useThreads.setState((s) => ({ list: upsertThread(s.list, t.thread) }))
  } catch (err) {
    // A thread gone since it was opened leaves; any other failure leaves
    // what was on screen and says what happened, so it can be asked again.
    if (err instanceof RpcError && err.code === ErrorCode.notFound) {
      gone(threadId)
      return
    }
    // The connection ending is no failure of the read: what is held stays,
    // and the next connection reads it again.
    if (err instanceof ConnectionClosedError) {
      stale.add(threadId)
      return
    }
    stale.add(threadId)
    setError(threadId, errorMessage(err))
    if (before) notify(t().errors.failed(t().errors.thread.open, errorMessage(err)))
  } finally {
    setLoading(threadId, false)
  }
}

export const conversationDomain: Domain = {
  bind: (client) => {
    const apply = (e: TimelineEvent) => update(e.params.threadId, (t) => applyEvent(t, e))
    const offs = [
      // A renamed or archived thread changes its row; a deleted one is gone.
      client.on('thread/changed', (params) =>
        params.thread
          ? apply({ method: 'thread/changed', params })
          : useTimelines.setState((s) => {
              const { [params.threadId]: _, ...rest } = s.byThread
              return { byThread: rest }
            }),
      ),
      client.on('turn/changed', (params) => apply({ method: 'turn/changed', params })),
      client.on('item/changed', (params) => apply({ method: 'item/changed', params })),
      client.on('item/delta', (params) => apply({ method: 'item/delta', params })),
    ]
    return () => offs.forEach((off) => off())
  },
  // Events were missed while disconnected: the open thread is read again
  // now; the others keep what they show, marked stale, until opened.
  sync: async (client) => {
    for (const id of Object.keys(useTimelines.getState().byThread)) stale.add(id)
    const open = openThreadId()
    if (!open) return
    stale.delete(open)
    await readThread(open, true)
    if (client.isClosed) return
  },
  // The connection is gone, another may come: what is loaded can stay.
  closed: () => {
    for (const id of Object.keys(useTimelines.getState().byThread)) stale.add(id)
    useTimelines.setState({ loading: {} })
  },
  disconnect: () => {
    clearAttachments()
    stale.clear()
    reading.clear()
    useTimelines.setState({ byThread: {}, loading: {}, errors: {} })
  },
}

export function useTimeline(threadId: string | undefined): Timeline | undefined {
  return useTimelines((s) => (threadId ? s.byThread[threadId] : undefined))
}

/** Whether the thread's page is on its way, and why the last read failed. */
export function useThreadReading(threadId: string | undefined): { loading: boolean; error: string | undefined } {
  const loading = useTimelines((s) => !!(threadId && s.loading[threadId]))
  const error = useTimelines((s) => (threadId ? s.errors[threadId] : undefined))
  return { loading, error }
}

/** Opens a thread. thread/resume also makes the gateway re-send requests
 * still waiting in it. A thread already held shows at once and is read
 * again only when it is stale. */
export function openThread(threadId: string): Promise<void> {
  go({ kind: 'thread', threadId })
  return readThread(threadId)
}

/** Resume the conversation behind the management pages and catch up after reconnects. */
export function returnToConversation(): void {
  const { previous } = useNavigation.getState()
  go(previous ?? { kind: 'draft', workspaceId: undefined })
  if (previous?.kind === 'thread') void readThread(previous.threadId)
}

/** Reads a thread again after a failed read. */
export function retryThread(threadId: string): Promise<void> {
  return readThread(threadId, true)
}

/** Opens a thread at one of its items: earlier pages are read until the
 * item's seq is loaded, then the timeline brings it into view. */
export async function openThreadAt(threadId: string, itemId: string, seq: number): Promise<void> {
  await openThread(threadId)
  await run((e) => e.thread.earlier, async () => {
    for (;;) {
      const t = useTimelines.getState().byThread[threadId]
      const beforeSeq = t && oldestSeq(t)
      if (!t?.hasMore || beforeSeq === undefined || beforeSeq <= seq) return
      const page = await gateway().call('thread/read', { threadId, beforeSeq, limit: PAGE_SIZE }, READ_TIMEOUT_MS)
      update(threadId, (cur) => prependPage(cur, page))
    }
  })
  focusItem({ threadId, itemId })
}

export function loadOlder(threadId: string): Promise<void | undefined> {
  return run((e) => e.thread.earlier, async () => {
    const t = useTimelines.getState().byThread[threadId]
    const beforeSeq = t && oldestSeq(t)
    if (!t?.hasMore || beforeSeq === undefined) return
    const page = await gateway().call('thread/read', { threadId, beforeSeq, limit: PAGE_SIZE }, READ_TIMEOUT_MS)
    update(threadId, (cur) => prependPage(cur, page))
  })
}

async function submit<T>(client: OllupiClient, call: (c: OllupiClient) => Promise<T>): Promise<T> {
  const backend = useConnection.getState().backend
  try {
    return await call(client)
  } catch (err) {
    if (!(err instanceof ConnectionClosedError || err instanceof RequestTimeoutError)) throw err
    // Retry once, only against the same server and a contract that accepts the key.
    for (let i = 0; i < 60; i++) {
      const state = useConnection.getState()
      if (state.backend !== backend) throw err
      if (state.gateway === 'connected') {
        const next = gateway()
        if (next.protocolSha256 !== PROTOCOL_SHA256) throw err
        return call(next)
      }
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    throw err
  }
}

/** Starts a thread from the draft screen with its first message, which
 * also names it. */
export function startThread(workspaceId: string | undefined, { text, files }: Message, environmentId?: string): Promise<boolean> {
  return run((e) => e.thread.start, async () => {
    const { model, approval: approvalPolicy, screen } = useNavigation.getState()
    const client = gateway()
    const title = titleFromMessage(text, files.map((f) => f.name))
    if (client.protocolSha256 === PROTOCOL_SHA256) {
      const threadId = crypto.randomUUID()
      let acceptedId: string = threadId
      await withMessageInput(text, files, async input => {
        if (client !== gateway() || screen !== useNavigation.getState().screen) throw new ConnectionClosedError('draft changed')
        await desktop.browser.handOver(DRAFT_BROWSER, threadId)
        if (client.isClosed) {
          await desktop.browser.handOver(threadId, DRAFT_BROWSER)
          throw new ConnectionClosedError('connection changed before submission')
        }
        try {
          const result = await submit(client, c => c.call('thread/start', {
            workspaceId, environmentId, title: title || undefined, approvalPolicy,
            firstMessage: { threadId, input, connection: model },
          }))
          acceptedId = result.thread.id
        } catch (err) {
          if (!(err instanceof ConnectionClosedError || err instanceof RequestTimeoutError)) {
            await desktop.browser.handOver(threadId, DRAFT_BROWSER)
          }
          throw err
        }
      })
      // Another device may have started the hub first. A local tab transfer
      // failure must not cause an already accepted message to be sent again.
      if (acceptedId !== threadId) {
        await run((e) => e.thread.open, () => desktop.browser.handOver(threadId, acceptedId))
      }
      modelSent(workspaceDraft(workspaceId), model)
      handOverPanel(DRAFT_BROWSER, acceptedId)
      if (screen === useNavigation.getState().screen) {
        void openThread(acceptedId)
      }
      return true
    }
    const { thread } = await client.call('thread/start', {
      workspaceId,
      environmentId,
      title: title || undefined,
    })
    // thread/changed has put it in the list already.
    store(thread.id, emptyTimeline(thread))
    stale.delete(thread.id)
    // The policy chosen on the draft's composer, before its first turn;
    // none inherits.
    if (approvalPolicy) await gateway().call('thread/updatePermissions', { threadId: thread.id, approvalPolicy, permissions: {} })
    // The pages the draft opened are the thread's, before its agent acts.
    await desktop.browser.handOver(DRAFT_BROWSER, thread.id)
    go({ kind: 'thread', threadId: thread.id })
    chooseModel(model)
    // The panel that stood beside the draft goes on beside its thread.
    handOverPanel(DRAFT_BROWSER, thread.id)
    await withMessageInput(text, files, (input) => startTurn(thread.id, input, model))
    modelSent(workspaceDraft(workspaceId), model)
    return true
  }).then(Boolean)
}

export type SendMode = 'steer' | 'queue'

/** What the person sends: text, files, or both. */
export interface Message {
  text: string
  files: File[]
}

/** Sends a message. While a turn runs, "steer" adds it to that turn
 * (turn/steer) and "queue" makes it a new turn that starts after it; on an
 * idle thread both start a turn. A steer that loses the race with the turn
 * ending (NoActiveTurn, TurnMismatch) is sent as a new turn instead, which
 * is what the message needs. */
export function sendMessage(threadId: string, { text, files }: Message, mode: SendMode): Promise<boolean> {
  return run((e) => e.thread.send, async () => {
    const model = useNavigation.getState().model
    await withMessageInput(text, files, async (input) => {
      const t = useTimelines.getState().byThread[threadId]
      const running = t && activeTurn(t)
      if (running && mode === 'steer') {
        try {
          const client = gateway()
          const params = { threadId, input, expectedTurnId: running.id }
          if (client.protocolSha256 === PROTOCOL_SHA256) {
            const clientRequestId = crypto.randomUUID()
            await submit(client, c => c.call('turn/steer', { ...params, clientRequestId }))
          } else await client.call('turn/steer', params)
          return
        } catch (err) {
          const ended = err instanceof RpcError && (err.code === ErrorCode.noActiveTurn || err.code === ErrorCode.turnMismatch)
          if (!ended) throw err
          // The rejected steer may already have consumed these uploads.
          if (files.length) return withMessageInput(text, files, parts => startTurn(threadId, parts, model))
        }
      }
      await startTurn(threadId, input, model)
    })
    return true
  }).then(Boolean)
}

async function startTurn(threadId: string, input: UserInput[], connection: string | undefined): Promise<void> {
  const client = gateway()
  const params = { threadId, input, connection }
  if (client.protocolSha256 === PROTOCOL_SHA256) {
    const clientRequestId = crypto.randomUUID()
    await submit(client, c => c.call('turn/start', { ...params, clientRequestId }))
  } else await client.call('turn/start', params)
  // The committed turn now carries this choice. Keeping a local override
  // would mask model changes sent by the hub or another device.
  modelSent(threadId, connection)
}

export function interrupt(threadId: string): Promise<void | undefined> {
  return run((e) => e.thread.stop, async () => {
    const t = useTimelines.getState().byThread[threadId]
    const running = t && activeTurn(t)
    if (running) await gateway().call('turn/interrupt', { threadId, turnId: running.id })
  })
}

/** Takes the thread's latest message back to write it again: a turn still
 * running stops, as Stop does, and the message, its text and its files,
 * goes back in the thread's box. The one that was sent stays in the
 * history; sending the box is a new message. */
export function editMessage(threadId: string, message: ItemRow): Promise<void | undefined> {
  return run((e) => e.thread.edit, async () => {
    const t = useTimelines.getState().byThread[threadId]
    const running = t && activeTurn(t)
    if (running) await gateway().call('turn/interrupt', { threadId, turnId: running.id })
    const files = await Promise.all((message.attachments ?? []).map((a) => attachmentFile(threadId, a)))
    reopenDraft(threadId, message.text ?? '', files)
  })
}

/** Sends a failed turn's messages again as one message of a new turn: their
 * texts, one after another (the one it was sent and any sent into it while
 * it ran), and the files they went with. */
export function retryTurn(threadId: string, messages: ItemRow[]): Promise<boolean> {
  return run((e) => e.thread.send, async () => {
    const model = useNavigation.getState().model
    const files = await Promise.all(messages.flatMap((message) => message.attachments ?? []).map((a) => attachmentFile(threadId, a)))
    const text = messages.flatMap((message) => (message.text ? [message.text] : [])).join('\n\n')
    await withMessageInput(text, files, (input) => startTurn(threadId, input, model))
    return true
  }).then(Boolean)
}

export function updateThreadPermissions(threadId: string, settings: PermissionSettings): Promise<boolean> {
  return run((e) => e.thread.permissions, async () => {
    // thread/changed brings the new row to the thread and the list.
    await gateway().call('thread/updatePermissions', { threadId, ...settings })
    return true
  }).then(Boolean)
}
