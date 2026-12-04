// The user's MCP servers, kept in ollupi with how each is doing
// (mcpServer/list). A change applies without a restart: ollupi closes the
// user's servers and starts them again when their tools are next needed,
// and tells every client of the change (mcpServer/changed). What a server
// runs with is kept as it is written and sent to it so; a command also
// inherits the backend's environment. How a server is doing is read on
// demand, since one can drop at any time; so are the tools, which change
// with the servers.

import type { MCPServer, MCPServerConfig, ToolDescriptor } from '@ollupi/protocol'
import { useEffect, useState } from 'react'
import { BROWSER_PROVIDER } from '../../../shared/ipc'
import { gateway, useConnection } from '../gateway/connection'
import { run } from '../gateway/run'

export interface ToolCatalog {
  servers: MCPServer[]
  tools: ToolDescriptor[]
}

/** Discovering MCP tools may start a sandbox. Only the two catalog tabs need it. */
export function useToolCatalog() {
  const connected = useConnection((s) => s.gateway === 'connected')
  const [catalog, setCatalog] = useState<ToolCatalog>()
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!connected) {
      setCatalog(undefined)
      return
    }
    let live = true
    const client = gateway()
    const unsubscribe = client.on('mcpServer/changed', () => setRevision((v) => v + 1))
    void run((e) => e.mcp.status, async () => {
      const [servers, tools] = await Promise.all([client.call('mcpServer/list', {}), client.call('tool/list', {})])
      if (live) setCatalog({ servers: servers.data, tools: tools.data })
    })
    return () => {
      live = false
      unsubscribe()
    }
  }, [connected, revision])
  return { catalog, refresh: () => setRevision((v) => v + 1) }
}

/** ollupi's rule for a server name (user.MCPServer): it prefixes the
 * server's tool names as <name>__<tool>. Says what is wrong: the format,
 * another server has the name, or the app's browser provider does, whose
 * tools would clash with its. */
export function nameError(name: string, taken: string[]): 'format' | 'taken' | 'builtin' | undefined {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(name) || name.includes('__')) return 'format'
  if (name === BROWSER_PROVIDER) return 'builtin'
  if (taken.includes(name)) return 'taken'
  return undefined
}

export type McpFields =
  | { name: string; transport: 'stdio'; command: string; args: string[]; env: Record<string, string> }
  | { name: string; transport: 'http'; url: string; headers: Record<string, string> }

/** A server as ollupi keeps it: one transport, and only what is set. */
export function serverOf(f: McpFields): MCPServerConfig {
  if (f.transport === 'stdio') {
    return { name: f.name, command: f.command, ...(f.args.length && { args: f.args }), ...(Object.keys(f.env).length && { env: f.env }) }
  }
  return { name: f.name, url: f.url, ...(Object.keys(f.headers).length && { headers: f.headers }) }
}

/** Adds a server, or replaces the one named was; a server renamed is the
 * old one removed once the new one is in. Resolves to whether it was. */
export function saveServer(f: McpFields, was?: string): Promise<boolean> {
  return run((e) => e.mcp.save, async () => {
    await gateway().call('mcpServer/set', serverOf(f))
    if (was && was !== f.name) await gateway().call('mcpServer/delete', { name: was })
    return true
  }).then(Boolean)
}

export function removeServer(name: string): Promise<void | undefined> {
  return run((e) => e.mcp.save, async () => {
    await gateway().call('mcpServer/delete', { name })
  })
}
