import type { RadarLogResult, WorkspaceRow } from '@ollupi/protocol'
import { Button, Textarea, cn } from '@ollupi/ui'
import { ArrowUpRight, Radar, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { openThread } from '../domains/conversation'
import { createJob, setPaused, useCron } from '../domains/cron'
import { useModels } from '../domains/models'
import { go, openPanel } from '../domains/navigation'
import { useThreads } from '../domains/threads'
import { updateWorkspaceInstructions, useWorkspaces } from '../domains/workspaces'
import { gateway } from '../gateway/connection'
import { run } from '../gateway/run'
import { useLocale } from '../i18n'

const jobName = 'radar-x'

export function RadarScreen({ workspace }: { workspace: WorkspaceRow }) {
  const zh = useLocale(s => s.locale === 'zh-CN')
  const pick = (cn: string, en: string) => zh ? cn : en
  const scan = pick('按关注说明浏览一轮 X，记录判断并将有价值的线索派给已有项目。', 'Scan X once using my focus, record decisions and route useful leads to existing projects.')
  const initial = pick(
    '关注 AI Agent 基础设施。将匹配 Go 或 Agent Runtime 的招聘岗位交给 me，将可复现的本地推理优化交给 ollupi-model，将有一手材料的 Agent 工程案例交给 ollupi。只选择已有项目，跳过营销和重复转述。',
    'Watch AI agent infrastructure. Route Go and runtime jobs to me, reproducible local inference improvements to ollupi-model, and first-hand engineering reports to ollupi. Use existing projects only. Skip promotions and reposts.',
  )
  const [focus, setFocus] = useState(workspace.instructions || initial)
  const [log, setLog] = useState<RadarLogResult>()
  const [revision, refresh] = useState(0)
  const [filter, setFilter] = useState<'all' | 'sent' | 'skip'>('all')
  const [busy, setBusy] = useState(false)
  const projects = useWorkspaces(s => s.list)
  const models = useModels(s => s.list)
  const jobs = useCron(s => s.jobs)
  const job = jobs?.find(j => j.workspaceId === workspace.id && j.name === jobName)
  const thread = useThreads(s => s.list.find(t => t.workspaceId === workspace.id && !t.archivedAt && !t.parentThreadId && (!job || t.id === job.threadId)))
  const model = models.find(m => m.connection === log?.connection)
  const dirty = focus.trim() !== (workspace.instructions ?? '')
  useEffect(() => {
    let active = true
    const load = async () => {
      const result = await run(() => 'Radar', () => gateway().call('radar/log', {}))
      if (active && result) setLog(result)
    }
    void load()
    const timer = window.setInterval(() => void load(), 15000)
    return () => { active = false; window.clearInterval(timer) }
  }, [revision, thread?.status, workspace.id])
  async function launch() {
    if (!model || busy) return
    setBusy(true)
    try {
      if (dirty && !(await updateWorkspaceInstructions(workspace.id, focus))) return
      await run(() => 'Radar', async () => {
        const client = gateway()
        const threadId = thread?.id ?? crypto.randomUUID()
        const message = { threadId, connection: model.connection, input: [{ type: 'text', text: scan }] }
        if (thread) await client.call('turn/start', { ...message, clientRequestId: crypto.randomUUID() })
        else await client.call('thread/start', { workspaceId: workspace.id, title: 'Radar · X', firstMessage: message })
        await openThread(threadId)
        openPanel('browser')
      })
    } finally { setBusy(false) }
  }
  const rows = log?.items ?? []
  const shown = rows.filter(i => filter === 'all' || (filter === 'sent' ? i.targets?.length : i.reason && !i.targets?.length))
  const active = thread && thread.status !== 'idle'
  const status = {
    idle: pick('空闲', 'Idle'),
    active: pick('运行中', 'Running'),
    waitingOnApproval: pick('等待审批', 'Approval needed'),
    waitingOnUserInput: pick('等待回复', 'Waiting for you'),
    waitingOnClient: pick('等待设备', 'Waiting for device'),
  }
  return (
    <div className="flex h-full flex-col">
      <header className="drag flex h-16 shrink-0 items-center gap-3 px-6">
        <Radar size={20} aria-hidden /><h1 className="text-title">Radar</h1>
        <span className="text-small text-fg-muted">{model?.connection} {model && (model.images ? pick('· 图文', '· Vision') : pick('· 纯文本', '· Text only'))}</span>
        <div className="no-drag ml-auto"><Button size="sm" variant="primary" disabled={!model || !!active || busy || !focus.trim()} loading={busy} onClick={() => void launch()}>{active ? pick('进行中', 'In progress') : dirty ? pick('保存并试跑', 'Save and scan') : pick('浏览一轮', 'Scan once')}</Button></div>
      </header>
      <div className="scroll-centered min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-3xl flex-col gap-6 px-6 pb-10 pt-3">
          <section className="flex flex-col gap-3">
            <label htmlFor="focus" className="text-ui font-semibold">{pick('在 X 上关注什么？', 'What should Radar look for on X?')}</label>
            <Textarea id="focus" rows={5} maxLength={20000} value={focus} onChange={e => setFocus(e.target.value)}
              placeholder={pick('例如，把 Agent 开发岗位交给 me，把有实测数据的推理优化交给 ollupi-model。跳过营销和重复转载。', 'For example, send engineering jobs to me and inference benchmarks to ollupi-model. Skip ads and reposts.')} />
            <div className="flex items-center gap-3">
              <p className="flex-1 text-small text-fg-muted">{pick('用内置浏览器只读查看 X 首页。每条匹配会在对应项目新建一个 Qwen 研究对话。', 'Reads your X home feed in the built-in browser. Each match starts a Qwen review in the relevant project.')}</p>
              <Button size="sm" disabled={!dirty || !focus.trim()} onClick={() => void updateWorkspaceInstructions(workspace.id, focus)}>{pick('保存说明', 'Save focus')}</Button>
            </div>
            {log && !model && <p className="text-small text-danger">{pick('请在模型设置中添加本机 qwen4 连接。不会切换到其他模型。', 'Add a localhost qwen4 connection in Models. No other model will be used.')}</p>}
            {model && !model.images && <button className="text-left text-small underline" onClick={() => go({ kind: 'models' })}>{pick('推理服务支持视觉后，在模型设置开启图片输入', 'Enable image input in Models once your server supports vision')}</button>}
          </section>
          <section className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface p-4">
            <div className="min-w-36 flex-1">
              <h2 className="text-ui font-semibold">{pick('定时浏览', 'Scheduled scans')}</h2>
              <p className="text-small text-fg-muted">{job ? job.paused ? pick('已暂停', 'Paused') : pick('下次 ', 'Next ') + new Date(job.nextRunAt).toLocaleString() : pick('先试跑并检查浏览器登录和审批。', 'Run once to check sign-in and permissions.')}</p>
            </div>
            {thread && <Button size="sm" onClick={() => void openThread(thread.id)}>{pick('浏览会话', 'Open scan')} · {status[thread.status]}</Button>}
            {job ? <Button size="sm" disabled={job.paused && !model} onClick={() => void setPaused(job, !job.paused)}>{job.paused ? pick('恢复', 'Resume') : pick('暂停', 'Pause')}</Button> :
              <Button size="sm" disabled={!jobs || !model || !thread || !!active || dirty || !focus.trim()} onClick={() => thread && void createJob(thread.id, jobName, '0 * * * *', scan, undefined)}>{pick('开启每小时浏览', 'Scan hourly')}</Button>}
          </section>
          <section>
            <div className="flex items-center gap-3 pb-2">
              <h2 className="mr-auto text-ui font-semibold">{pick('最近记录', 'Recent posts')} · {rows.length}</h2>
              {(['all', 'sent', 'skip'] as const).map(key => <button key={key} aria-pressed={filter === key} className={cn('rounded-full px-3 py-1 text-small', filter === key ? 'bg-surface font-semibold' : 'text-fg-muted hover:bg-hover')} onClick={() => setFilter(key)}>{({all: pick('全部','All'), sent: pick('已派发','Routed'), skip: pick('跳过','Skipped')})[key]}</button>)}
              <button aria-label={pick('刷新','Refresh')} onClick={() => refresh(x => x + 1)}><RefreshCw size={14}/></button>
            </div>
            {shown.length === 0 && <p className="py-6 text-small text-fg-muted">{pick('暂无符合条件的记录。', 'No matching posts yet.')}</p>}
            {shown.map(({ post, seenAt, reason, targets }) => <article key={post.id} className="flex flex-col gap-2 border-t border-line py-4">
              <div className="flex gap-3 text-small text-fg-muted"><a className="hover:underline" href={'https://x.com/'+post.author+'/status/'+post.id} target="_blank" rel="noreferrer">@{post.author} ↗</a><time>{new Date(seenAt).toLocaleString()}</time></div>
              <p className="line-clamp-3 break-words text-ui">{post.text || pick('图片帖', 'Photo post')}</p>
              <p className="text-small text-fg-muted">{reason ?? pick('待判断', 'Pending')}</p>
              <div className="flex flex-wrap gap-2">{targets?.map(t => <button key={t.threadId} onClick={() => void openThread(t.threadId)} className="flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-small hover:bg-hover">{projects.find(p => p.id === t.workspaceId)?.name ?? t.workspaceId}<ArrowUpRight size={13}/></button>)}</div>
            </article>)}
          </section>
        </div>
      </div>
    </div>
  )
}
