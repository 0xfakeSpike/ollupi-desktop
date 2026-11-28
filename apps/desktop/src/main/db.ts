// The app's own SQLite: what the main process needs to read before the
// window connects — the servers it may connect to, and this Mac's id as
// their device. One row per setting, kept in plain text: the app asks this
// Mac's keychain for nothing.

import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, renameSync } from 'node:fs'
import { hostname } from 'node:os'
import { dirname } from 'node:path'

export class Db {
  private readonly db: DatabaseSync

  constructor(file: string) {
    mkdirSync(dirname(file), { recursive: true })
    this.db = open(file)
    this.db.exec('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
  }

  get(key: string): string | undefined {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
    return row?.value
  }

  set(key: string, value: string): void {
    this.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value)
  }

  delete(key: string): void {
    this.db.prepare('DELETE FROM settings WHERE key = ?').run(key)
  }
}

/** Opens the file, setting a broken one aside rather than keeping the app
 * from starting. */
function open(file: string): DatabaseSync {
  try {
    return new DatabaseSync(file)
  } catch (err) {
    console.error('the settings database is set aside', err)
    renameSync(file, `${file}.broken`)
    return new DatabaseSync(file)
  }
}

/** This Mac as the servers know it, the device the app's browser tools run
 * on: an id made once and kept, so a call handed to it waits across
 * reconnects and restarts, and the Mac's name, which may change. */
export function thisDevice(db: Db): { id: string; name: string } {
  let id = db.get('device')
  if (!id) {
    id = randomUUID()
    db.set('device', id)
  }
  return { id, name: hostname().replace(/\.local$/, '') || 'Mac' }
}
