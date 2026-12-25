import { Button, Textarea } from '@ollupi/ui'
import { Radar } from 'lucide-react'
import { useEffect, useState } from 'react'
import { openThread } from '../domains/conversation'
import { useModels } from '../domains/models'
import { go, openPanel, useNavigation } from '../domains/navigation'
import { radarProjects, startRadar, useRadar } from '../domains/radar'
import { useWorkspaces } from '../domains/workspaces'
import { gateway } from '../gateway/connection'
import { run } from '../gateway/run'
import { useLocale } from '../i18n'
import { desktop } from '../platform/desktop'

export function RadarScreen() {
  const zh = useLocale((s) => s.locale === 'zh-CN')
  const pick = (cn: string, en: string) => (zh ? cn : en)
  const defaultFocus = pick(
    '关注 AI Agent 基础设施。将匹配 Go 或 Agent Runtime 的招聘岗位交给对应项目，将可复现的本地推理优化交给 ollupi-model，将有一手材料的 Agent 工程案例交给 ollupi。只选择已有项目，跳过营销和重复转述。',
    'Watch AI agent infrastructure. Route Go and runtime jobs to the relevant project, reproducible local inference improvements to ollupi-model, and first-hand engineering reports to ollupi. Use existing projects only. Skip promotions and reposts.',
  )
  const [savedFocus, setSavedFocus] = useState<string>()
  const [focus, setFocus] = useState('')
  const [busy, setBusy] = useState(false)
  const running = useRadar(s => s.threadId)
  const projects = radarProjects(useWorkspaces(s => s.list))
  const models = useModels((s) => s.list)
  const model = models.find((m) => m.name === 'qwen4' || m.name === 'local/qwen4') ?? models[0]
  const dirty = focus.trim() !== savedFocus

  useEffect(() => {
    let active = true
    void run(() => 'Radar', async () => {
      const saved = await desktop.radar.focus()
      if (!active) return
      setSavedFocus(saved)
      setFocus(saved || defaultFocus)
    })
    return () => { active = false }
  }, [defaultFocus])

  function submit(scan: boolean) {
    if (busy || !focus.trim()) return
    setBusy(true)
    void run(() => 'Radar', async () => {
      if (dirty) {
        await desktop.radar.saveFocus(focus.trim())
        setSavedFocus(focus.trim())
      }
      if (!scan || !model || useNavigation.getState().screen.kind !== 'radar') return
      const id = await startRadar(gateway(), focus.trim(), model.connection, () => useWorkspaces.getState().list, zh)
      if (useNavigation.getState().screen.kind === 'radar') {
        void openThread(id)
        openPanel('browser')
      }
    }).finally(() => setBusy(false))
  }

  return (
    <div className="flex h-full flex-col">
      <header className="drag flex h-16 shrink-0 items-center gap-3 px-6">
        <Radar size={20} aria-hidden />
        <h1 className="text-title">Radar</h1>
        {model && (
          <span className="text-small text-fg-muted">
            {model.connection} {model.images ? pick('· 图文', '· Vision') : pick('· 纯文本', '· Text only')}
          </span>
        )}
        <div className="no-drag ml-auto">
          {running ? (
            <Button size="sm" onClick={() => void openThread(running)}>{pick('查看本轮浏览', 'View current scan')}</Button>
          ) : (
            <Button size="sm" variant="primary" disabled={!model || busy || !focus.trim() || !projects.length} loading={busy} onClick={() => submit(true)}>
              {dirty ? pick('保存并浏览', 'Save and scan') : pick('浏览一轮', 'Scan once')}
            </Button>
          )}
        </div>
      </header>
      <div className="scroll-centered min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-3xl flex-col gap-6 px-6 pb-10 pt-3">
          <section className="flex flex-col gap-3">
            <label htmlFor="focus" className="text-ui font-semibold">
              {pick('在 X 上关注什么？', 'What should Radar look for on X?')}
            </label>
            <Textarea
              id="focus"
              rows={5}
              disabled={savedFocus === undefined || busy}
              maxLength={20000}
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder={pick(
                '例如，把 Agent 开发岗位交给 me，把有实测数据的推理优化交给 ollupi-model。跳过营销和重复转载。',
                'For example, send engineering jobs to me and inference benchmarks to ollupi-model. Skip ads and reposts.',
              )}
            />
            <div className="flex items-center gap-3">
              <p className="flex-1 text-small text-fg-muted">
                {pick(
                  'Radar 只读浏览 X 首页，按关注说明筛选新推文。每条有价值的推文会在最匹配的项目中新建一个研究对话。',
                  'Radar reads your X timeline and starts a research conversation in the best matching project for each worthwhile new post.',
                )}
              </p>
              <Button size="sm" disabled={busy || !dirty || !focus.trim()} onClick={() => submit(false)}>
                {pick('保存说明', 'Save focus')}
              </Button>
            </div>
            {!model && (
              <button className="text-left text-small text-danger underline" onClick={() => go({ kind: 'models' })}>
                {pick('请先在模型设置中添加可用模型', 'Add a model connection in Models first')}
              </button>
            )}
            {!projects.length && <p className="text-small text-fg-muted">{pick('请先添加一个项目来接收推文。', 'Add a project to receive posts first.')}</p>}
          </section>
        </div>
      </div>
    </div>
  )
}
