import { describe, expect, it } from 'vitest'
import { documentChange } from './documentChange'

const original = 'Release\n\nShip on Friday 🟡.\nDone.\n'
const change = {
  path: 'plan.md', added: 1, removed: 1,
  before: 'sha256:53e2cc66fc71ef1063b5a8d461b55f1eee1b31ad873e7ed8ede0b2cfc7771416',
  after: 'sha256:e1d25cb4eb2017b8b38db090d57a21c071d714dba030b30e36457ca10b3ff732',
  diff: '--- a/plan.md\n+++ b/plan.md\n@@ -2,3 +2,3 @@\n \n-Ship on Friday 🟡.\n+Ship on Thursday 🟢.\n Done.\n',
}

describe('document review', () => {
  it('marks the changed words in the complete original document', async () => {
    expect(await documentChange(original, change)).toEqual({
      before: 'Release\n\nShip on ', removed: 'Friday 🟡', added: 'Thursday 🟢', after: '.\nDone.\n',
    })
  })

  it('shows both full dates even when the first digit is identical', async () => {
    const source = 'Release on 24 Dec.'
    const revision = {
      ...change, before: 'sha256:9f3cd0090bfe18f8377f9d0474a1fa7d2d69a64880feee1a36145119e7dd1e6c', after: 'sha256:3bf48e0dd54a445b2ddb250eaecf94b6fe606fc5372188ab1bd478dba5e0112f',
      diff: '--- a/date.txt\n+++ b/date.txt\n@@ -1 +1 @@\n-Release on 24 Dec.\n+Release on 25 Dec.\n',
    }
    expect(await documentChange(source, revision)).toMatchObject({ removed: '24', added: '25' })
  })

  it('leaves the frozen diff alone for stale, incomplete or complex revisions', async () => {
    expect(await documentChange(original + 'New text', change)).toBeUndefined()
    expect(await documentChange(original, { ...change, after: change.before })).toBeUndefined()
    expect(await documentChange(original, { ...change, added: 2 })).toBeUndefined()
    expect(await documentChange(original, { ...change, diff: '' })).toBeUndefined()
  })
})
