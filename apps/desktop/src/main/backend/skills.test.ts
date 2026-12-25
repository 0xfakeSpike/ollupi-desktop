import { chmod, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readSkillFolder } from './skills'

let dir: string

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ollupi-skill-'))
})

afterAll(() => rm(dir, { recursive: true, force: true }))

const b64 = (s: string) => Buffer.from(s).toString('base64')

describe('readSkillFolder', () => {
  it('reads every file of the folder for the server, leaving hidden ones and links behind', async () => {
    const at = join(dir, 'hello')
    await mkdir(join(at, 'scripts'), { recursive: true })
    await mkdir(join(at, '.git'), { recursive: true })
    await writeFile(join(at, 'SKILL.md'), '---\nname: hello\n---\n')
    await writeFile(join(at, 'scripts', 'run.py'), 'print(1)\n')
    await chmod(join(at, 'scripts', 'run.py'), 0o755)
    await writeFile(join(at, 'asset.unknown'), Buffer.from([0, 255, 128, 0]))
    await writeFile(join(at, '.git', 'HEAD'), 'ref')
    await symlink('/etc/hosts', join(at, 'hosts'))
    const read = await readSkillFolder(at)
    expect(read).toEqual({
      ok: true,
      folder: 'hello',
      files: expect.arrayContaining([
        { path: 'SKILL.md', data: b64('---\nname: hello\n---\n') },
        { path: 'asset.unknown', data: 'AP+AAA==' },
        { path: 'scripts/run.py', data: b64('print(1)\n'), executable: true },
      ]),
    })
    expect(read.ok && read.files).toHaveLength(3)
  })

  it('says why a folder cannot be read', async () => {
    expect(await readSkillFolder(join(dir, 'missing'))).toMatchObject({ ok: false, error: expect.stringContaining('ENOENT') })
  })
})
