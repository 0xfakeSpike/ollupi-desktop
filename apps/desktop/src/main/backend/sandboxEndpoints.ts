import { closeSync, lstatSync, mkdirSync, openSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export interface SandboxEndpoint {
  driver: string
  url: string
  token: string
  rootPath?: string
}

const managedMacID = 'mac-managed'
const upsert = `INSERT INTO sandbox_endpoints (id, driver, url, token, root_path) VALUES (?, ?, ?, ?, ?)`
const legacyCloudflareKey = 'local-cloudflare-sandbox'

/** Shared with Ollupi's Go endpoint store. Opens the DB only for the operation. */
export class SandboxEndpoints {
  private readonly path: string

  constructor(home: string) {
    this.path = join(home, 'data', 'sandbox-settings.sqlite')
  }

  get(id: string): SandboxEndpoint | undefined {
    return this.use((db) => {
      const row = db.prepare('SELECT driver, url, token, root_path AS rootPath FROM sandbox_endpoints WHERE id = ?').get(id)
      if (!row) return
      const { rootPath, ...endpoint } = row as unknown as SandboxEndpoint
      return rootPath ? { ...endpoint, rootPath } : endpoint
    })
  }

  set(id: string, e: SandboxEndpoint): void {
    this.use((db) => db.prepare(upsert + `
      ON CONFLICT(id) DO UPDATE SET driver = excluded.driver, url = excluded.url, token = excluded.token, root_path = excluded.root_path
    `).run(id, e.driver, e.url, e.token, e.rootPath ?? null))
  }

  importCloudflare(e: SandboxEndpoint): void {
    this.use((db) => db.prepare(upsert + ' ON CONFLICT(id) DO NOTHING').run('cloudflare', e.driver, e.url, e.token, e.rootPath ?? null))
  }

  managedMac(): SandboxEndpoint | undefined {
    return this.get(managedMacID)
  }

  saveManagedMac(url: string, token: string, rootPath: string): void {
    this.set(managedMacID, { driver: 'mac-workspace', url, token, rootPath })
  }

  legacyCloudflare(): unknown {
    return this.use((db) => {
      if (hasLegacySettings(db)) return db.prepare('SELECT value FROM settings WHERE key = ?').get(legacyCloudflareKey)?.value
    })
  }

  removeLegacyCloudflare(): void {
    this.use((db) => {
      if (hasLegacySettings(db)) db.prepare('DELETE FROM settings WHERE key = ?').run(legacyCloudflareKey)
    })
  }

  private use<T>(action: (db: DatabaseSync) => T): T {
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 })
    try {
      closeSync(openSync(this.path, 'wx', 0o600))
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
    }
    const info = lstatSync(this.path)
    if (!info.isFile() || (info.mode & 0o077) !== 0) {
      throw new Error('sandbox-settings.sqlite must be a private file with mode 600.')
    }
    const db = new DatabaseSync(this.path)
    try {
      db.exec(`PRAGMA busy_timeout = 5000;
        CREATE TABLE IF NOT EXISTS sandbox_endpoints (
          id TEXT PRIMARY KEY NOT NULL,
          driver TEXT NOT NULL CHECK (length(driver) > 0),
          url TEXT NOT NULL CHECK (length(url) > 0),
          token TEXT NOT NULL CHECK (length(token) > 0),
          root_path TEXT
        )`)
      const rootColumn = db.prepare("SELECT 1 FROM pragma_table_info('sandbox_endpoints') WHERE name = 'root_path'")
      if (!rootColumn.get()) {
        db.exec('BEGIN IMMEDIATE')
        try {
          if (!rootColumn.get()) {
            db.exec('ALTER TABLE sandbox_endpoints ADD COLUMN root_path TEXT')
          }
          db.exec('COMMIT')
        } catch (error) {
          db.exec('ROLLBACK')
          throw error
        }
      }
      return action(db)
    } finally {
      db.close()
    }
  }
}

function hasLegacySettings(db: DatabaseSync): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'settings'").get()
}
