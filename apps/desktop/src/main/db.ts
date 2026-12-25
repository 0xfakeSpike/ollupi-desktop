// SQLite storage for the main process, with one row per setting.

import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, renameSync } from 'node:fs'
import { hostname } from 'node:os'
import { dirname } from 'node:path'
import type { RadarItem, RadarState } from '../shared/ipc'

export class Db {
  private readonly db: DatabaseSync

  constructor(file: string) {
    mkdirSync(dirname(file), { recursive: true })
    this.db = open(file)
    this.db.exec('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
    this.db.exec('CREATE TABLE IF NOT EXISTS radar_items (post_id TEXT PRIMARY KEY, seen_at INTEGER NOT NULL, data TEXT NOT NULL)')
    this.db.exec('CREATE INDEX IF NOT EXISTS radar_items_recent ON radar_items(seen_at DESC)')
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

  radarRead(): RadarState {
    const focus = this.get('radar.focus') ?? ''
    const rows = this.db.prepare('SELECT data FROM radar_items ORDER BY seen_at DESC LIMIT 100').all() as { data: string }[]
    const items: RadarItem[] = []
    for (const row of rows) {
      try {
        items.push(JSON.parse(row.data) as RadarItem)
      } catch {
        // Skip corrupt entries cleanly.
      }
    }
    return { focus, items }
  }

  radarSaveFocus(focus: string): void {
    this.set('radar.focus', focus)
  }

  radarPut(item: RadarItem): void {
    this.db.prepare(
      'INSERT INTO radar_items (post_id, seen_at, data) VALUES (?, ?, ?) ON CONFLICT(post_id) DO UPDATE SET seen_at = excluded.seen_at, data = excluded.data',
    ).run(item.post.id, item.seenAt, JSON.stringify(item))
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
