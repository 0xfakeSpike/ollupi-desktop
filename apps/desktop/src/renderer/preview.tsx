import { ActionCard, Button } from '@ollupi/ui'
import { createRoot } from 'react-dom/client'
import './src/styles.css'

const Approve = () => (
  <ActionCard
    tone="warning"
    title="允许运行这条命令？"
    status={
      <button type="button" className="flex items-center gap-1 rounded-full text-ui font-medium text-fg-muted">
        看细节
      </button>
    }
    actions={
      <>
        <Button size="md" variant="ghost">
          先不要
          <kbd className="ml-1.5 font-sans text-caption opacity-60">Esc</kbd>
        </Button>
        <Button size="md" className="bg-canvas hover:bg-raised">
          这件事里都可以
        </Button>
        <Button size="md" variant="primary">
          可以
          <kbd className="ml-1.5 font-sans text-caption opacity-60">↵</kbd>
        </Button>
      </>
    }
  >
    <p className="selectable truncate rounded-xl bg-canvas px-3 py-2 font-mono text-ui text-fg">git status --short</p>
    <p className="text-ui text-fg">在「ollupi-desktop」文件夹里运行。</p>
  </ActionCard>
)

const Danger = () => (
  <ActionCard
    tone="danger"
    title="允许完全访问这台电脑？"
    actions={
      <>
        <Button size="md" variant="ghost">
          先不要
          <kbd className="ml-1.5 font-sans text-caption opacity-60">Esc</kbd>
        </Button>
        <Button size="md" variant="danger">
          完全访问
        </Button>
      </>
    }
  >
    <p className="text-ui text-fg">它可以在这台电脑上运行任何命令、读写任何文件。</p>
  </ActionCard>
)

const Question = () => (
  <ActionCard
    tone="accent"
    title="先用哪个模型？"
    actions={
      <>
        <Button size="md" variant="secondary">
          deepseek-flash
        </Button>
        <Button size="md" variant="primary">
          可以
        </Button>
      </>
    }
  >
    <div className="flex flex-col gap-1.5">
      <div className="flex min-h-8 items-center gap-2 rounded-xl bg-canvas px-3 py-1.5">
        <span className="size-3.5 rounded-full border-2 border-ink" />
        <span className="text-ui text-fg">deepseek-flash</span>
        <span className="text-small text-fg-muted">快，日常够用</span>
      </div>
      <div className="flex min-h-8 items-center gap-2 rounded-xl px-3 py-1.5">
        <span className="size-3.5 rounded-full border-2 border-line-strong" />
        <span className="text-ui text-fg">deepseek-reasoner</span>
        <span className="text-small text-fg-muted">先想再答</span>
      </div>
    </div>
  </ActionCard>
)

createRoot(document.getElementById('root')!).render(
  <div className="mx-auto flex max-w-thread flex-col gap-5 px-6 py-10">
    <Approve />
    <Danger />
    <Question />
  </div>,
)
