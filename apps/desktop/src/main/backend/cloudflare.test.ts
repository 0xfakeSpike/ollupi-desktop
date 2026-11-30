import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Db } from '../db'
import { LocalCloudflareStore } from './cloudflare'
import { SandboxEndpoints } from './sandboxEndpoints'

const key = 'local-cloudflare-sandbox'
const homes: string[] = []
const credential = { url: 'https://sandbox.example.com', token: 'fixture-token' }
const cloudflareRoot = '/workspace'
const input = { ...credential, rootPath: cloudflareRoot }
const encrypted = JSON.stringify({ url: credential.url, encryptedToken: 'cHJvdGVjdGVk' })

function fixture() {
  const home = mkdtempSync(join(tmpdir(), 'ollupi-sandbox-settings-'))
  homes.push(home)
  const legacy = new Db(':memory:')
  const file = join(home, 'data', 'deployment.sqlite')
  const legacyFile = join(home, 'data', 'sandbox-settings.sqlite')
  const portable = join(home, 'data', 'cloudflare-sandbox.json')
  const decrypt = vi.fn(() => credential.token)
  const store = new LocalCloudflareStore(home, legacy, decrypt)
  const endpoints = new SandboxEndpoints(home)
  return { home, legacy, file, legacyFile, portable, decrypt, store, endpoints }
}

function addEncryptedRow(file: string): void {
  mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  try {
    db.exec('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
    db.prepare('INSERT INTO settings VALUES (?, ?)').run(key, encrypted)
    chmodSync(file, 0o600)
  } finally {
    db.close()
  }
}

afterEach(() => {
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true })
})

describe('LocalCloudflareStore', () => {
  it('saves credentials in the sandbox_endpoints table without accessing the keychain', () => {
    const { file, decrypt, store, endpoints } = fixture()
    expect(store.read()).toEqual({ url: '', hasToken: false, rootPath: cloudflareRoot })
    store.save({ ...input, url: credential.url + '/' })
    expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(endpoints.get('cloudflare')).toEqual({ driver: 'cloudflare', ...input })
    expect(store.read()).toEqual({ url: credential.url, hasToken: true, rootPath: cloudflareRoot })
    expect(decrypt).not.toHaveBeenCalled()
  })

  it('imports the portable JSON and does not overwrite the saved row on restart', () => {
    const { portable, store, endpoints, decrypt } = fixture()
    mkdirSync(dirname(portable), { recursive: true })
    writeFileSync(portable, JSON.stringify(credential), { mode: 0o600 })
    expect(store.read()).toEqual({ url: credential.url, hasToken: true, rootPath: cloudflareRoot })
    expect(existsSync(portable)).toBe(false)
    expect(endpoints.get('cloudflare')).toEqual({ driver: 'cloudflare', ...credential })

    writeFileSync(portable, JSON.stringify({ url: 'https://old.example.com', token: 'stale-token' }), { mode: 0o600 })
    expect(store.read()).toEqual({ url: credential.url, hasToken: true, rootPath: cloudflareRoot })
    expect(endpoints.get('cloudflare')).toEqual({ driver: 'cloudflare', ...credential })
    expect(existsSync(portable)).toBe(false)
    expect(decrypt).not.toHaveBeenCalled()
  })

  it('migrates the old encrypted SQLite credential and preserves other Desktop settings', () => {
    const { legacyFile, home, legacy, decrypt, store, endpoints } = fixture()
    legacy.set('device', 'existing-device')
    addEncryptedRow(legacyFile)
    store.migrate()
    expect(decrypt).toHaveBeenCalledExactlyOnceWith(Buffer.from('protected'))
    expect(endpoints.get('cloudflare')).toEqual({ driver: 'cloudflare', ...credential })
    expect(endpoints.legacyCloudflare()).toBeUndefined()
    expect(legacy.get('device')).toBe('existing-device')

    const disconnectedKeychain = vi.fn(() => { throw new Error('locked') })
    expect(new LocalCloudflareStore(home, legacy, disconnectedKeychain).read()).toEqual({ url: credential.url, hasToken: true, rootPath: cloudflareRoot })
    expect(disconnectedKeychain).not.toHaveBeenCalled()
  })

  it('also migrates a credential from the older Desktop settings database', () => {
    const { legacy, decrypt, store, endpoints } = fixture()
    legacy.set(key, encrypted)
    expect(store.read()).toEqual({ url: credential.url, hasToken: true, rootPath: cloudflareRoot })
    expect(endpoints.get('cloudflare')).toEqual({ driver: 'cloudflare', ...credential })
    expect(legacy.get(key)).toBeUndefined()
    expect(decrypt).toHaveBeenCalledTimes(1)
  })

  it('keeps source credentials if migration fails', () => {
    const { legacyFile, store, decrypt, endpoints } = fixture()
    addEncryptedRow(legacyFile)
    decrypt.mockImplementationOnce(() => { throw new Error('locked') })
    expect(() => store.migrate()).toThrow(/Allow access/)
    expect(endpoints.legacyCloudflare()).toBe(encrypted)
    expect(endpoints.get('cloudflare')).toBeUndefined()
  })

  it('keeps the token only when the bridge URL stays the same', () => {
    const { store, endpoints } = fixture()
    store.save(input)
    store.save({ url: credential.url + '/', token: '', rootPath: '/workspace/projects' })
    expect(endpoints.get('cloudflare')).toEqual({ driver: 'cloudflare', ...credential, rootPath: '/workspace/projects' })
    expect(() => store.save({ ...input, url: 'https://another.example.com', token: '' })).toThrow()
    expect(() => store.save({ ...input, url: 'http://sandbox.example.com' })).toThrow()
    expect(() => store.save({ ...input, rootPath: '/workspace/../outside' })).toThrow(/inside \/workspace/)
    expect(store.read().rootPath).toBe('/workspace/projects')
  })
})
