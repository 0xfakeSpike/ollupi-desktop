import { expect, it, vi } from 'vitest'

vi.mock('../gateway/http', () => ({ gatewayPath: () => '/upload', gatewayFetch: vi.fn() }))
import { gatewayFetch } from '../gateway/http'
import { withMessageInput } from './attachments'

it('limits simultaneous uploads and keeps message order when uploads finish in reverse', async () => {
  let active = 0
  let peak = 0
  vi.mocked(gatewayFetch).mockImplementation(async (_, init) => {
    peak = Math.max(peak, ++active)
    const name = (init!.body as File).name
    await new Promise(resolve => setTimeout(resolve, 5 - Number(name)))
    active--
    return Response.json({ uploadId: name })
  })
  const files = ['1', '2', '3', '4'].map(name => new File(['a'], name))
  const parts = await withMessageInput('text', files, async input => input)
  expect(peak).toBe(3)
  expect(parts).toEqual([{ type: 'text', text: 'text' }, ...files.map(file => ({ type: 'upload', uploadId: file.name }))])
})
