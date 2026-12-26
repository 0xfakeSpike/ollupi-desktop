// Shown until the window is connected and the first sync is done: reading
// the server settings, connecting, no server yet, or a failure and what to
// do about it. Presented as a floating Dusk frosted-glass artifact card with
// the living wolf emblem and a calm twilight stage.

import { errorMessage } from '@ollupi/client'
import { ArrowRight, ChevronRight, Cloud, Globe, Laptop, RotateCw, Server, Sparkles, TriangleAlert, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import type { BackendFailure } from '../../../../shared/ipc'
import { useConnection } from '../../gateway/connection'
import { useLocale, useT, type Messages } from '../../i18n'
import { desktop } from '../../platform/desktop'
import { ProceduralBreakout } from '../common/wolf/ProceduralBreakout'
import { WolfCanvas } from '../common/wolf/WolfCanvas'
import type { WolfState } from '../common/wolf/wolfEngine'
import { Emblem, Horizon } from '../common/wolf/Wolf'
import { ServersDialog } from '../settings/ServersSection'

export const useWelcomePreview = create<{ open: boolean }>()(() => ({ open: false }))
export const openWelcomePreview = () => useWelcomePreview.setState({ open: true })
export const closeWelcomePreview = () => useWelcomePreview.setState({ open: false })

type PreviewMode = 'welcome' | 'connect' | 'connecting' | 'failed' | 'lab'

const LAB_STATES: { id: WolfState; zh: string; en: string }[] = [
  { id: 'sleep', zh: '睡觉', en: 'Sleep' },
  { id: 'stretch', zh: '伸懒腰', en: 'Stretch' },
  { id: 'wake', zh: '起身', en: 'Wake' },
  { id: 'sit', zh: '蹲坐', en: 'Sit' },
  { id: 'think', zh: '思考', en: 'Think' },
  { id: 'trot', zh: '奔跑', en: 'Trot' },
  { id: 'alert', zh: '提醒', en: 'Alert' },
  { id: 'happy', zh: '开心', en: 'Happy' },
  { id: 'turn', zh: '转身', en: 'Spin' },
]

/** Interactive full-window preview of the Dusk glass startup / onboarding
 * states, reachable from Settings -> General at any time. */
export function WelcomePreview({ onClose }: { onClose(): void }) {
  const m = useT()
  const zh = useLocale((s) => s.locale === 'zh-CN')
  const [mode, setMode] = useState<PreviewMode>('welcome')
  const [labPose, setLabPose] = useState<WolfState>('sit')
  const [labYaw, setLabYaw] = useState<number | undefined>(undefined)
  const [labBreakoutKey, setLabBreakoutKey] = useState<number | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const tabs: { id: PreviewMode; label: string }[] = [
    { id: 'welcome', label: zh ? '首次引导' : 'Welcome' },
    { id: 'connect', label: zh ? '连接方式' : 'Connect' },
    { id: 'connecting', label: zh ? '连接中' : 'Connecting' },
    { id: 'failed', label: zh ? '连接失败' : 'Error' },
    { id: 'lab', label: zh ? '小狼互动' : 'Wolf Lab' },
  ]

  const footer = (
    <div className="no-drag fixed bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[rgb(24_22_40_/_0.88)] p-1 backdrop-blur-xl ring-1 ring-white/14 shadow-[0_12px_32px_rgba(0,0,0,0.48)]">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => setMode(tab.id)}
          className={
            mode === tab.id
              ? 'no-drag cursor-pointer rounded-full bg-[#f6f2ea] px-3.5 py-1.5 text-small font-semibold text-[#181526] transition-colors'
              : 'no-drag cursor-pointer rounded-full px-3.5 py-1.5 text-small font-medium text-[#b9b2c9] transition-colors hover:text-white'
          }
        >
          {tab.label}
        </button>
      ))}
      <span aria-hidden className="mx-0.5 h-4 w-px bg-white/15" />
      <button
        type="button"
        onClick={() => void desktop.playBreakout()}
        className="no-drag flex cursor-pointer items-center gap-1 rounded-full px-3.5 py-1.5 text-small font-medium text-[#e7c3b2] transition-colors hover:bg-white/10 hover:text-white"
      >
        <Sparkles size={12} aria-hidden />
        {zh ? '破框入场' : 'Breakout'}
      </button>
    </div>
  )

  return (
    <div className="fixed inset-0 z-50">
      <Shell draggable={false} footer={footer}>
        <button
          type="button"
          aria-label={m.common.close}
          onClick={onClose}
          className="no-drag absolute top-4 right-4 z-10 flex size-8 cursor-pointer items-center justify-center rounded-full bg-white/8 text-[#c7c0d8] transition-colors hover:bg-white/14 hover:text-white focus-visible:ring-3 focus-visible:ring-[#e7c3b2]/60 focus-visible:outline-none"
        >
          <X size={15} aria-hidden />
        </button>
        {mode === 'welcome' && (
          <div key="welcome" className="animate-enter flex flex-col items-center gap-5 text-center">
            <HeroEmblem />
            <div className="flex flex-col gap-1.5">
              <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.025em] text-[#f6f2ea]">
                {zh ? '欢迎来到 Ollupi' : 'Welcome to Ollupi'}
              </h1>
              <p className="text-ui leading-relaxed text-[#b5aec6]">{m.shell.backend.unsetHint}</p>
            </div>
            <div className="flex w-full flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="dusk-cta no-drag flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-ui font-semibold focus-visible:ring-3 focus-visible:ring-[#e7c3b2]/60 focus-visible:outline-none"
              >
                <Laptop size={16} aria-hidden />
                <span>{zh ? '在本机开始' : 'Start on this Mac'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('connect')}
                className="dusk-ghost-btn no-drag flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-ui font-medium focus-visible:ring-3 focus-visible:ring-[#e7c3b2]/50 focus-visible:outline-none"
              >
                <Globe size={15} aria-hidden />
                <span>{zh ? '连接已有服务器' : 'Connect to a server'}</span>
              </button>
            </div>
          </div>
        )}
        {mode === 'connect' && (
          <div key="connect" className="animate-enter flex flex-col items-center gap-5 text-center">
            <PairedIcons source={<Server size={22} className="text-[#e7c3b2]" aria-hidden />} />
            <div className="flex flex-col gap-1.5">
              <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.02em] text-[#f6f2ea]">
                {zh ? '选择运行位置' : 'Choose where to run'}
              </h1>
              <p className="text-small leading-relaxed text-[#b5aec6]">
                {zh ? '本机直连、远程机器，或通过 Cloudflare 隧道安全接入。' : 'Run locally, on a remote host, or behind a secure tunnel.'}
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 text-left">
              <ConnectOptionRow
                icon={<Laptop size={16} className="text-[#e7c3b2]" aria-hidden />}
                title={zh ? '这台 Mac' : 'This Mac'}
                subtitle={zh ? '本地引擎 · 即开即用' : 'Local engine · instant setup'}
                onClick={() => setMode('connecting')}
              />
              <ConnectOptionRow
                icon={<Server size={16} className="text-[#b8aaf2]" aria-hidden />}
                title={zh ? '远程服务器' : 'Remote server'}
                subtitle={zh ? '连接局域网或云服务器' : 'Connect via LAN or VPS'}
                onClick={() => setMode('connecting')}
              />
              <ConnectOptionRow
                icon={<Cloud size={16} className="text-[#9ec5f0]" aria-hidden />}
                title="Cloudflare Tunnel"
                subtitle={zh ? '跨设备安全远程访问' : 'Secure access from anywhere'}
                onClick={() => setMode('connecting')}
              />
            </div>
            <button
              type="button"
              onClick={() => setMode('welcome')}
              className="no-drag cursor-pointer text-small text-[#9d96b0] transition-colors hover:text-[#f6f2ea]"
            >
              {zh ? '返回' : 'Back'}
            </button>
          </div>
        )}
        {mode === 'connecting' && (
          <div key="connecting" className="animate-enter flex flex-col items-center gap-5 text-center">
            <HeroEmblem orbit />
            <div className="flex flex-col items-center gap-1.5">
              <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.02em] text-[#f6f2ea]">Ollupi</h1>
              <span className="text-ui text-[#c7c0d8]">{m.shell.backend.connecting}</span>
            </div>
            <div className="opal-track h-1.5 w-full max-w-[220px]" aria-hidden>
              <div className="opal-indeterminate" />
            </div>
          </div>
        )}
        {mode === 'lab' && (
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="flex size-56 items-center justify-center rounded-3xl bg-white/5 ring-1 ring-white/10">
              {labBreakoutKey !== null ? (
                <ProceduralBreakout
                  key={labBreakoutKey}
                  size={220}
                  onComplete={() => {
                    // Leave the final Dusk Wolf emblem on screen briefly so user can inspect it
                    setTimeout(() => setLabBreakoutKey((cur) => (cur === labBreakoutKey ? null : cur)), 1400)
                  }}
                />
              ) : (
                <WolfCanvas pose={labPose} yawDeg={labYaw} size={220} trackCursor interactive />
              )}
            </div>
            <div className="flex flex-col gap-1">
              <h1 className="text-[18px] font-semibold text-[#f6f2ea]">{zh ? '3D SDF 实时小狼' : 'Live 3D SDF Wolf'}</h1>
              <p className="text-small text-[#b9b2c9]">{zh ? '纯代码实时渲染 · 零视频资源 · 可 360° 转身' : 'Pure code · Zero video assets · 360° turn'}</p>
            </div>
            <button
              type="button"
              onClick={() => setLabBreakoutKey(Date.now())}
              className="no-drag cursor-pointer rounded-full bg-[#e7c3b2] px-4 py-1.5 text-small font-semibold text-[#181526] transition-opacity hover:opacity-90"
            >
              {zh ? (labBreakoutKey !== null ? '↻ 重播 3D 破框入场' : '▶ 播放 3D 破框入场') : (labBreakoutKey !== null ? '↻ Replay 3D breakout' : '▶ Play 3D breakout')}
            </button>
            <div className="flex w-full max-w-[260px] items-center gap-2 text-small text-[#b9b2c9]">
              <span className="shrink-0 tabular-nums">{labYaw ?? 0}°</span>
              <input
                type="range"
                min={0}
                max={360}
                value={labYaw ?? 0}
                onChange={(e) => setLabYaw(Number(e.target.value))}
                className="no-drag h-1.5 flex-1 cursor-pointer accent-[#e7c3b2]"
              />
              {labYaw !== undefined && (
                <button
                  type="button"
                  onClick={() => setLabYaw(undefined)}
                  className="no-drag cursor-pointer text-[#e7c3b2] hover:underline"
                >
                  {zh ? '重置' : 'Auto'}
                </button>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-1.5">
              {LAB_STATES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setLabPose(s.id)
                    if (s.id === 'turn') setLabYaw(undefined)
                  }}
                  className={
                    labPose === s.id
                      ? 'no-drag cursor-pointer rounded-full bg-[#f6f2ea] px-3 py-1 text-small font-semibold text-[#181526]'
                      : 'no-drag cursor-pointer rounded-full bg-white/8 px-3 py-1 text-small font-medium text-[#c7c0d8] transition-colors hover:bg-white/14 hover:text-white'
                  }
                >
                  {zh ? s.zh : s.en}
                </button>
              ))}
            </div>
          </div>
        )}
        {mode === 'failed' && (
          <div key="failed" className="animate-enter flex flex-col items-center gap-5 text-center">
            <HeroEmblem alert />
            <div className="flex flex-col gap-2">
              <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.02em] text-[#f6f2ea]">{m.shell.backend.remoteFailed}</h1>
              <p className="rounded-2xl bg-[rgb(255_120_120_/_0.08)] px-4 py-3 text-left text-small leading-relaxed text-[#f1d5d5] ring-1 ring-[rgb(255_140_140_/_0.2)]">
                {m.shell.backend.failure.remote.host('https://gateway.example.com')}
              </p>
            </div>
            <div className="flex w-full flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setMode('connecting')}
                className="dusk-cta no-drag flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-ui font-semibold focus-visible:ring-3 focus-visible:ring-[#e7c3b2]/60 focus-visible:outline-none"
              >
                <RotateCw size={16} aria-hidden />
                <span>{m.shell.backend.retry}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('connect')}
                className="dusk-ghost-btn no-drag flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-ui font-medium focus-visible:ring-3 focus-visible:ring-[#e7c3b2]/50 focus-visible:outline-none"
              >
                <Globe size={15} aria-hidden />
                <span>{m.shell.backend.connectionSettings}</span>
              </button>
            </div>
          </div>
        )}
      </Shell>
    </div>
  )
}

/** Zao-inspired paired-icon visual anchor: source icon -> Ollupi Dusk icon. */
function PairedIcons({ source }: { source: ReactNode }) {
  return (
    <div className="flex items-center justify-center gap-3 pt-1">
      <div
        className="flex size-14 items-center justify-center rounded-[18px]"
        style={{
          background: 'linear-gradient(180deg, rgb(255 255 255 / 0.11) 0%, rgb(255 255 255 / 0.04) 100%)',
          boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.18), 0 10px 24px -8px rgb(0 0 0 / 0.55)',
        }}
      >
        {source}
      </div>
      <ArrowRight size={15} aria-hidden className="text-[#8e86a4]" />
      <div
        className="flex size-14 items-center justify-center rounded-[18px] p-1"
        style={{
          background: 'linear-gradient(180deg, rgb(255 255 255 / 0.14) 0%, rgb(255 255 255 / 0.04) 100%)',
          boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.22), 0 10px 24px -8px rgb(0 0 0 / 0.55)',
        }}
      >
        <Emblem className="size-full rounded-[14px]" />
      </div>
    </div>
  )
}

/** Frosted dark-glass row button matching the Zao onboarding list craft. */
function ConnectOptionRow({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: ReactNode
  title: string
  subtitle: string
  onClick(): void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="no-drag flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-[rgb(255_255_255_/_0.055)] px-3.5 py-3 text-left ring-1 ring-white/10 transition-all duration-150 hover:bg-[rgb(255_255_255_/_0.095)] hover:ring-white/18 active:scale-[0.99] focus-visible:ring-3 focus-visible:ring-[#e7c3b2]/60 focus-visible:outline-none"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/7 ring-1 ring-white/10">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui font-medium text-[#f4f0e8]">{title}</span>
        <span className="block truncate text-small text-[#9d96b0]">{subtitle}</span>
      </span>
      <ChevronRight size={15} aria-hidden className="shrink-0 text-[#8a83a0]" />
    </button>
  )
}

export function BackendScreen() {
  const backend = useConnection((s) => s.backend)
  const gateway = useConnection((s) => s.gateway)
  const lastError = useConnection((s) => s.lastError)
  const m = useT().shell.backend

  if (backend.status === 'failed') {
    return (
      <Shell>
        <Failure failure={backend.failure} />
      </Shell>
    )
  }
  if (backend.status === 'unset') {
    return (
      <Shell>
        <div className="flex flex-col items-center gap-6 text-center">
          <HeroEmblem />
          <div className="flex flex-col gap-2">
            <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.02em] text-[#f6f2ea]">{m.unset}</h1>
            <p className="text-ui leading-relaxed text-[#b9b2c9]">{m.unsetHint}</p>
          </div>
          <div className="flex w-full flex-col gap-2.5">
            <StartHere />
            <ConnectionSettings />
          </div>
        </div>
      </Shell>
    )
  }
  const label =
    backend.status === 'starting' ? m.starting : backend.status === 'stopped' ? m.stopped : gateway === 'reconnecting' ? m.reconnecting : m.connecting
  const connecting = backend.status === 'starting' || gateway === 'connecting' || gateway === 'reconnecting'
  return (
    <Shell>
      <div className="flex flex-col items-center gap-6 text-center">
        <HeroEmblem orbit={connecting} />
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.02em] text-[#f6f2ea]">Ollupi</h1>
          <div role="status" aria-live="polite" className="flex flex-col items-center gap-1.5">
            <span className="text-ui text-[#c7c0d8]">{label}</span>
            {gateway === 'reconnecting' && lastError && (
              <span className="max-w-xs text-small leading-snug text-[#9b93ad]">{lastError}</span>
            )}
          </div>
        </div>
        {connecting && (
          <div className="opal-track h-1.5 w-full max-w-[220px]" aria-hidden>
            <div className="opal-indeterminate" />
          </div>
        )}
        {/* The settings are out of reach until the first sync, so a server
            that cannot be reached is changed from here. */}
        {backend.status === 'ready' && (
          <div className="w-full pt-1">
            <ConnectionSettings />
          </div>
        )}
      </div>
    </Shell>
  )
}

/** The 3D Dusk Wolf breaking out above the moonlit emblem rim with a soft
 * breathing twilight halo and optional orbit ring while connecting. */
function HeroEmblem({ orbit = false, alert = false }: { orbit?: boolean; alert?: boolean }) {
  return (
    <div className="relative flex size-28 items-center justify-center">
      <div
        aria-hidden
        className="dusk-halo pointer-events-none absolute -inset-6 rounded-full"
        style={alert ? { background: 'radial-gradient(circle, rgb(244 128 128 / 0.28) 0%, transparent 70%)' } : undefined}
      />
      {orbit && <div aria-hidden className="dusk-orbit pointer-events-none absolute -inset-1" />}
      <Emblem className="relative size-24 drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)]" animate />
      {alert && (
        <span className="absolute right-1 bottom-1 flex size-7 items-center justify-center rounded-full bg-[#3a2029] text-[#ff9b9b] ring-2 ring-[#1c1a2e]">
          <TriangleAlert size={14} aria-hidden />
        </span>
      )}
    </div>
  )
}

/** The server this app runs itself, on the Mac it is installed on. */
function StartHere() {
  const m = useT().shell.backend
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const start = async (): Promise<void> => {
    setBusy(true)
    setError(undefined)
    try {
      await desktop.local.start()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => void start()}
        className="dusk-cta no-drag flex h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-ui font-semibold focus-visible:ring-3 focus-visible:ring-[#e7c3b2]/60 focus-visible:outline-none"
      >
        <Laptop size={16} aria-hidden className={busy ? 'animate-pulse' : undefined} />
        <span>{busy ? m.starting : m.startHere}</span>
      </button>
      {error && <p className="text-small text-[#f2b880]">{error}</p>}
    </div>
  )
}

function Shell({ children, draggable = true, footer }: { children: ReactNode; draggable?: boolean; footer?: ReactNode }) {
  return (
    <div className={`dusk-stage ${draggable ? 'drag' : 'no-drag'} flex h-full flex-col items-center justify-center p-6`}>
      <div className="dusk-card no-drag z-1 w-full max-w-[368px] rounded-[30px] px-7 py-8">{children}</div>
      <Horizon
        force
        className="pointer-events-none fixed right-0 bottom-0 left-0 mx-auto h-auto w-[min(78vw,620px)] opacity-30"
      />
      {footer}
    </div>
  )
}

function Failure({ failure }: { failure: BackendFailure }) {
  const [restarting, setRestarting] = useState(false)
  const m = useT()
  const remote = failure.kind === 'remote'
  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <HeroEmblem alert />
      <div className="flex flex-col gap-2">
        <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.02em] text-[#f6f2ea]">
          {remote ? m.shell.backend.remoteFailed : m.shell.backend.failed}
        </h1>
        <p className="selectable rounded-2xl bg-[rgb(255_120_120_/_0.08)] px-4 py-3 text-left text-small leading-relaxed text-[#f1d5d5] ring-1 ring-[rgb(255_140_140_/_0.2)]">
          {failureText(m, failure)}
        </p>
      </div>
      <div className="flex w-full flex-col gap-2.5">
        <button
          type="button"
          disabled={restarting}
          onClick={() => {
            setRestarting(true)
            void desktop.backend.restart().finally(() => setRestarting(false))
          }}
          className="dusk-cta no-drag flex h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-ui font-semibold focus-visible:ring-3 focus-visible:ring-[#e7c3b2]/60 focus-visible:outline-none"
        >
          <RotateCw size={16} aria-hidden className={restarting ? 'animate-spin' : undefined} />
          <span>{remote ? m.shell.backend.retry : m.common.restartBackend}</span>
        </button>
        <ConnectionSettings />
      </div>
    </div>
  )
}

function failureText(m: Messages, f: BackendFailure): string {
  const w = m.shell.backend.failure
  switch (f.kind) {
    case 'reported':
      return f.message ?? w.reported
    case 'remote':
      return w.remote[f.refused](f.url)
  }
}

/** The servers to choose among, while the settings cannot be reached. */
function ConnectionSettings() {
  const [open, setOpen] = useState(false)
  const m = useT().shell.backend
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="dusk-ghost-btn no-drag flex h-10 w-full items-center justify-center gap-2 rounded-2xl px-4 text-ui font-medium focus-visible:ring-3 focus-visible:ring-[#e7c3b2]/50 focus-visible:outline-none"
      >
        <Globe size={15} aria-hidden />
        <span>{m.connectionSettings}</span>
      </button>
      {open && <ServersDialog onClose={() => setOpen(false)} />}
    </>
  )
}
