import { lstatSync, readFileSync, rmSync } from 'node:fs'
import { join, posix } from 'node:path'
import type { CloudflareSandboxInput, CloudflareSandboxSettings } from '../../shared/ipc'
import type { Db } from '../db'
import { SandboxEndpoints, type SandboxEndpoint } from './sandboxEndpoints'

const KEY = 'local-cloudflare-sandbox'
const defaultRoot = '/workspace'

/** Reads and edits this deployment's Cloudflare bridge settings from Desktop. */
export class LocalCloudflareStore {
  private readonly portableFile: string
  private readonly endpoints: SandboxEndpoints

  constructor(home: string, private readonly legacy: Db, private readonly decryptLegacy: (encrypted: Buffer) => string) {
    this.portableFile = join(home, 'data', 'cloudflare-sandbox.json')
    this.endpoints = new SandboxEndpoints(home)
  }

  read(): CloudflareSandboxSettings {
    const saved = this.migrate()
    return { url: saved?.url ?? '', hasToken: !!saved, rootPath: saved?.rootPath ?? defaultRoot }
  }

  save(input: CloudflareSandboxInput): void {
    const url = bridgeURL(input.url)
    const rootPath = bridgeRoot(input.rootPath)
    const saved = input.token.trim() ? undefined : this.migrate()
    const token = saved?.url === url ? saved.token : bridgeToken(input.token)
    this.endpoints.set('cloudflare', { driver: 'cloudflare', url, token, rootPath })
    this.removeLegacy()
  }

  migrate(): SandboxEndpoint | undefined {
    const current = this.endpoints.get('cloudflare')
    if (current && (current.driver !== 'cloudflare' || !current.url.trim() || !current.token.trim())) {
      throw new Error('The saved Cloudflare sandbox endpoint is incomplete.')
    }
    const previous = current ?? this.readPortable() ?? this.readEncrypted()
    if (!previous) return
    if (!current) this.endpoints.importCloudflare(previous)
    this.removeLegacy()
    return current ?? this.endpoints.get('cloudflare')
  }

  private readPortable(): SandboxEndpoint | undefined {
    let info
    try {
      info = lstatSync(this.portableFile)
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return
      throw err
    }
    if (!info.isFile() || (info.mode & 0o077) !== 0) {
      throw new Error('cloudflare-sandbox.json must be a private file with mode 600.')
    }
    const value = credentialObject(readFileSync(this.portableFile, 'utf8'))
    return { driver: 'cloudflare', url: bridgeURL(value.url), token: bridgeToken(value.token) }
  }

  private readEncrypted(): SandboxEndpoint | undefined {
    const saved = this.endpoints.legacyCloudflare() ?? this.legacy.get(KEY)
    if (saved === undefined) return
    const value = credentialObject(saved)
    if (typeof value.encryptedToken !== 'string' || !value.encryptedToken) {
      throw new Error('The saved Cloudflare bridge credential is incomplete.')
    }
    let token: string
    try {
      token = this.decryptLegacy(Buffer.from(value.encryptedToken, 'base64'))
    } catch {
      throw new Error('Allow access to Ollupi Safe Storage to migrate the saved Cloudflare bridge token.')
    }
    return { driver: 'cloudflare', url: bridgeURL(value.url), token: bridgeToken(token) }
  }

  private removeLegacy(): void {
    rmSync(this.portableFile, { force: true })
    this.endpoints.removeLegacyCloudflare()
    this.legacy.delete(KEY)
  }
}

function credentialObject(raw: unknown): Record<string, unknown> {
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>
    } catch {
      // Report a malformed file without including any credential contents.
    }
  }
  throw new Error('The saved Cloudflare bridge credential is invalid.')
}

function bridgeToken(input: unknown): string {
  if (typeof input !== 'string' || !input.trim()) throw new Error('Enter a token for this Cloudflare bridge.')
  const token = input.trim()
  if (Buffer.byteLength(token) > 4096 || /[\u0000-\u0020\u007f]/.test(token)) throw new Error('The Cloudflare token contains invalid characters.')
  return token
}

function bridgeURL(input: unknown): string {
  const url = typeof input === 'string' ? URL.parse(input.trim()) : null
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.href.includes('?') || url.href.includes('#')) {
    throw new Error('Enter an HTTPS Cloudflare bridge URL without credentials, a query, or a fragment.')
  }
  return url.href.replace(/\/+$/, '')
}

function bridgeRoot(input: string): string {
  const path = posix.resolve('/', input.trim() || defaultRoot)
  if ((input.trim() && !posix.isAbsolute(input.trim())) || /[\\\u0000-\u001f\u007f]/.test(input) ||
      (path !== defaultRoot && !path.startsWith(defaultRoot + '/'))) {
    throw new Error('Choose /workspace or a directory inside /workspace in the Cloudflare sandbox.')
  }
  return path
}
