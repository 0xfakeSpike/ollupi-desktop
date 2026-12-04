import type { OllupiClient } from '@ollupi/client'
import type { CronChangedNotification, TodoChangedNotification } from '@ollupi/protocol'
import { expect, it } from 'vitest'
import { cronDomain, useCron } from './cron'
import { todosDomain, useTodos } from './todos'

it('applies every todo and cron change when a thread is deleted in one commit', async () => {
  let updateTodo!: (event: TodoChangedNotification) => void
  let updateCron!: (event: CronChangedNotification) => void
  const todos = [1, 2].map((id) => ({
    id, title: String(id), status: 'handed' as const, threadId: 'thread', createdAt: '', updatedAt: '',
  }))
  const jobs = ['a', 'b'].map((id) => ({ id, threadId: 'thread' }))
  const client = {
    on(method: string, listener: () => void) {
      if (method === 'todo/changed') updateTodo = listener
      if (method === 'cron/changed') updateCron = listener
      return () => {}
    },
    snapshot: async (method: string) => ({
      result: { seq: 10, data: method === 'todo/list' ? todos : jobs }, newer: [],
    }),
  } as unknown as OllupiClient

  try {
    todosDomain.bind!(client)
    cronDomain.bind!(client)
    await todosDomain.sync!(client)
    await cronDomain.sync!(client)
    for (const todo of todos) updateTodo({ seq: 11, todo: { ...todo, status: 'open', threadId: undefined } })
    for (const job of jobs) updateCron({ seq: 11, id: job.id, threadId: job.threadId, job: null })
    // A delayed notification already covered by the snapshot cannot restore the old link.
    updateTodo({ seq: 10, todo: todos[0]! })
    expect(useTodos.getState().list?.map((t) => [t.id, t.status, t.threadId])).toEqual([
      [1, 'open', undefined], [2, 'open', undefined],
    ])
    expect(useCron.getState().jobs).toEqual([])
  } finally {
    todosDomain.disconnect!()
    cronDomain.disconnect!()
  }
})
