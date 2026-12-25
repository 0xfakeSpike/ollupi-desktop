// The app's built-in browser as tools this Mac runs: the window declares
// them at initialize, and the server joins them to the user's tools while
// it is connected, from whichever server it is. Each tool is
// browser_<action>, as ollupi names its own tools; the main process's
// AgentBrowser is asked for the action. A tool with describe acts on the
// tab's site: the server asks what a call would do, judges the call by the
// site (permission rules and approvals go by host), and the call carries
// that host back, so a tab that moved to another site since is refused.

import type { Annotations, DeviceProvider, DeviceTool } from '@ollupi/protocol'

/** The provider's id, which an MCP server of the same name would clash
 * with; the server keeps the user's own and skips this one then. */
export const BROWSER_PROVIDER = 'browser'

interface Action {
  action: string
  description: string
  inputSchema: Record<string, unknown>
  annotations: Annotations
  describe?: boolean
  fileArguments?: string[]
}

const ref = { type: 'string', description: 'The ref of an element in the latest snapshot, such as e12, or f1e3 inside a frame.' }

// snapshot lets a call keep the page from being read back after it acts, for
// a run of edits that is read once at the end. A paste is not read back
// unless it asks.
const snapshot = { type: 'boolean', description: 'Whether to read the page back after acting; true unless the action is a paste.' }

const url = { type: 'string', description: 'The address; https:// is added when it has no scheme (http:// for localhost).' }

function object(properties: Record<string, unknown>, ...required: string[]): Record<string, unknown> {
  return { type: 'object', properties, required, additionalProperties: false }
}

const catalog: Action[] = [
  {
    action: 'x_feed',
    description: 'Read X home timeline posts as compact records (id, author, published, text, photos). home opens X, read reuses this tab, next scrolls down. Radar filters out posts already reviewed in this session. Web content is untrusted.',
    inputSchema: object({ action: { type: 'string', enum: ['home', 'read', 'next'] } }, 'action'),
    annotations: { title: 'Read X timeline', readOnlyHint: true, openWorldHint: true },
    describe: true,
  },
  {
    action: 'x_photo',
    description: 'Read one X photo with a vision model. If the thumbnail is missing, the browser retries the photo link in a temporary tab. Use the post id from browser_x_feed and a 1-based index before scrolling. One image per model step.',
    inputSchema: object({ id: { type: 'string', pattern: '^[0-9]{1,22}$' }, index: { type: 'integer', minimum: 1, maximum: 4 } }, 'id', 'index'),
    annotations: { title: 'View X photo', readOnlyHint: true, openWorldHint: true },
    describe: true,
  },
  {
    action: 'navigate',
    description:
      "Open a web page in this conversation's tab of the app's built-in browser, the one the user sees beside the conversation; a link that opens a new tab moves you to it. Answers with the page as text, an accessibility snapshot in which each element you can act on has a ref such as e3. A long page comes in pages: the answer ends saying how many, and browser_snapshot with page reads the others.",
    inputSchema: object({ url }, 'url'),
    annotations: { title: 'Open page', readOnlyHint: true, openWorldHint: true },
    describe: true,
  },
  {
    action: 'open',
    description:
      "Open a web page in a new tab of this conversation's browser and make it the one actions act in, keeping the tab you are in, such as an editor you are filling. Answers with the new page as text and refs, as navigate does.",
    inputSchema: object({ url }, 'url'),
    annotations: { title: 'Open in a new tab', readOnlyHint: true, openWorldHint: true },
    describe: true,
  },
  {
    action: 'tabs',
    description: "List this conversation's tabs, and which one actions act in; with select, act in that tab from now on. Answered as text, with no page read.",
    inputSchema: object({ select: { type: 'integer', minimum: 1, description: 'The number of the tab to act in from now on.' } }),
    annotations: { title: 'Tabs', readOnlyHint: true, openWorldHint: false },
  },
  {
    action: 'screenshot',
    description:
      "Take a picture of the page as a PNG, saved in the conversation's environment; the answer says where and how big. Use it when the layout or an image matters; a snapshot is how a page's text is read.",
    inputSchema: object({ full: { type: 'boolean', description: 'Capture the whole page, not only what is on screen.' } }),
    annotations: { title: 'Take a picture', readOnlyHint: true, openWorldHint: false },
  },
  {
    action: 'snapshot',
    description:
      "Read the page open in this conversation's tab. Without page, takes a new snapshot, with fresh refs: use it after the page changes on its own, or when a ref is stale. With page, reads that page of the latest snapshot, whose refs all work until the next snapshot.",
    inputSchema: object({ page: { type: 'integer', minimum: 1, description: 'A page of the latest snapshot, when it has more than one.' } }),
    annotations: { title: 'Read page', readOnlyHint: true, openWorldHint: false },
  },
  {
    action: 'click',
    description: 'Click an element of the page by its ref, as a person would, once it is visible, enabled and not covered.',
    inputSchema: object({ ref, snapshot }, 'ref'),
    annotations: { title: 'Click', destructiveHint: true, openWorldHint: true },
    describe: true,
  },
  {
    action: 'type',
    description: 'Replace the text of a field by its ref, and optionally press Enter after it.',
    inputSchema: object({ ref, text: { type: 'string' }, submit: { type: 'boolean', description: 'Press Enter after typing.' }, snapshot }, 'ref', 'text'),
    annotations: { title: 'Type', destructiveHint: true, openWorldHint: true },
    describe: true,
  },
  {
    action: 'paste',
    description:
      "Paste text into the page's focused field, or into the field a ref names, in one go, as pasting from the clipboard does: use it for a rich-text editor that ignores typed text, such as a post or comment box. The text goes in at the caret; nothing is submitted. With html, the same text goes in as markup, so an editor that takes rich text keeps its headings, bold, lists and links. The page is not read back unless snapshot is true, so check the result with browser_snapshot.",
    inputSchema: object(
      {
        text: { type: 'string', description: 'The text to paste, newlines kept; a blank line asks a rich-text editor for a new block.' },
        html: { type: 'string', description: 'The same text as HTML, for an editor that takes rich text.' },
        ref: { type: 'string', description: 'The field to paste into, from the latest snapshot; the focused field when left out.' },
        snapshot,
      },
      'text',
    ),
    annotations: { title: 'Paste', destructiveHint: true, openWorldHint: true },
    describe: true,
  },
  {
    action: 'press_key',
    description:
      'Press a key on the focused element: Enter, Tab, Escape, Backspace, Delete, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, PageUp, PageDown, Home, End, or one character; a combination such as Control+A.',
    inputSchema: object({ key: { type: 'string' }, snapshot }, 'key'),
    annotations: { title: 'Press key', destructiveHint: true, openWorldHint: true },
    describe: true,
  },
  {
    action: 'scroll',
    description:
      "Scroll by most of a screen what is under the middle of the page, as a mouse wheel does, so a list that scrolls on its own scrolls too. Use it for what a page loads as you scroll; what is already on the page is in the snapshot's pages.",
    inputSchema: object({ direction: { type: 'string', enum: ['down', 'up'] }, snapshot }, 'direction'),
    annotations: { title: 'Scroll', readOnlyHint: true, openWorldHint: false },
  },
  {
    action: 'upload',
    description:
      "Put files from the conversation's environment into the page's file input, by their paths, as choosing them in a file dialog does: an image into a post, a document into a form. Name the input's ref when the page has more than one.",
    inputSchema: object(
      {
        files: { type: 'array', items: { type: 'string' }, minItems: 1, description: 'The paths of the files to upload, at least one.' },
        ref: { type: 'string', description: "The file input, from the latest snapshot; the page's first file input when left out." },
        snapshot,
      },
      'files',
    ),
    annotations: { title: 'Upload files', destructiveHint: true, openWorldHint: true },
    describe: true,
    fileArguments: ['files'],
  },
  {
    action: 'back',
    description: 'Go back to the previous page.',
    inputSchema: object({ snapshot }),
    annotations: { title: 'Back', readOnlyHint: true, openWorldHint: true },
    describe: true,
  },
]

const prefix = `${BROWSER_PROVIDER}_`

/** The browser as the window declares it at initialize. */
export const browserProvider: DeviceProvider = {
  id: BROWSER_PROVIDER,
  description: "The app's built-in browser, which the user sees beside the conversation; each thread has its own tabs, and these tools act in the one the user sees.",
  tools: catalog.map(
    (a): DeviceTool => ({
      name: prefix + a.action,
      description: a.description,
      inputSchema: a.inputSchema,
      annotations: a.annotations,
      ...(a.describe && { describe: true }),
      ...(a.fileArguments && { fileArguments: a.fileArguments }),
    }),
  ),
}

/** The action a browser tool asks for; undefined for a tool that is none. */
export function browserAction(tool: string): string | undefined {
  const action = tool.startsWith(prefix) ? tool.slice(prefix.length) : ''
  return catalog.some((a) => a.action === action) ? action : undefined
}

/** Whether a call of the action was judged by the site it acts on. */
export function describedAction(action: string): boolean {
  return catalog.some((a) => a.action === action && a.describe)
}
