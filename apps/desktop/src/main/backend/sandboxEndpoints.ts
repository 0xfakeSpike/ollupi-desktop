import { closeSync, lstatSync, mkdirSync, openSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'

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
  private readonly legacyPath: string

  constructor(home: string) {
    this.path = join(home, 'data', 'deployment.sqlite')
    this.legacyPath = join(home, 'data', 'sandbox-settings.sqlite')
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
    privateDatabase(this.path)
    const db = new DatabaseSync(this.path)
    try {
      db.exec(`PRAGMA busy_timeout = 5000;
        CREATE TABLE IF NOT EXISTS sandbox_endpoints (
          id TEXT PRIMARY KEY NOT NULL,
          driver TEXT NOT NULL CHECK (length(driver) > 0),
          url TEXT NOT NULL CHECK (length(url) > 0),
          token TEXT NOT NULL CHECK (length(token) > 0),
          root_path TEXT
        );
        CREATE TABLE IF NOT EXISTS deployment_migrations (name TEXT PRIMARY KEY NOT NULL)`)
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
      moveLegacyEndpoints(db, this.legacyPath)
      return action(db)
    } finally {
      db.close()
    }
  }
}

function privateDatabase(path: string): void {
  const info = lstatSync(path)
  if (!info.isFile() || (info.mode & 0o077) !== 0) {
    throw new Error(`${basename(path)} must be a private file with mode 600.`)
  }
}

function moveLegacyEndpoints(db: DatabaseSync, path: string): void {
  const marker = 'sandbox-settings.sqlite'
  const migrated = db.prepare('SELECT 1 FROM deployment_migrations WHERE name = ?')
  if (migrated.get(marker)) return
  try {
    privateDatabase(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }

  const source = pathToFileURL(path)
  source.searchParams.set('mode', 'ro')
  db.prepare('ATTACH DATABASE ? AS legacy_sandbox').run(source.href)
  try {
    db.exec('BEGIN IMMEDIATE')
    try {
      if (!migrated.get(marker)) {
        const legacyTable = db.prepare("SELECT 1 FROM legacy_sandbox.sqlite_schema WHERE type = 'table' AND name = ?")
        if (legacyTable.get('sandbox_endpoints')) {
          const root = db.prepare("SELECT 1 FROM pragma_table_info('sandbox_endpoints', 'legacy_sandbox') WHERE name = 'root_path'").get()
          db.exec(`INSERT INTO sandbox_endpoints (id, driver, url, token, root_path)
            SELECT id, driver, url, token, ${root ? 'root_path' : 'NULL'}
            FROM legacy_sandbox.sandbox_endpoints WHERE true ON CONFLICT(id) DO NOTHING`)
        }
        if (legacyTable.get('settings')) {
          db.exec(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            INSERT INTO settings (key, value) SELECT key, value FROM legacy_sandbox.settings
            WHERE true ON CONFLICT(key) DO NOTHING`)
        }
        db.prepare('INSERT INTO deployment_migrations (name) VALUES (?)').run(marker)
      }
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  } finally {
    db.exec('DETACH DATABASE legacy_sandbox')
  }
}

function hasLegacySettings(db: DatabaseSync): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'settings'").get()
}
