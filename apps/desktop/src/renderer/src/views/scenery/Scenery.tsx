import { Button, Field, Select, Switch, cn } from '@ollupi/ui'
import { ArrowRight, Check, ChevronLeft, ChevronRight, Expand, Heart, MapPin, Palette, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { go } from '../../domains/navigation'
import { chooseScenery, configure, places, travel, useScenery } from '../../domains/scenery'
import { useLocale } from '../../i18n'
import { Landscape, minutes } from './Landscape'

function useChinese() {
  return useLocale((s) => s.locale === 'zh-CN')
}

function Destination() {
  const { place, favorites, style, lake } = useScenery()
  const zh = useChinese()
  const favorite = favorites.includes(place)
  return (
    <>
      <div className="flex items-center gap-2">
        <Select
          aria-label={zh ? '旅行地点' : 'Destination'}
          className="min-w-0 flex-1"
          value={place}
          onChange={(e) => travel(Number(e.target.value))}
        >
          {places.map((p, i) => (
            <option key={i} value={i}>
              {favorites.includes(i) ? '♥ ' : ''}
              {p[zh ? 0 : 1]}
            </option>
          ))}
        </Select>
        <button
          type="button"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-ink hover:bg-selected"
          aria-label={zh ? '收藏此地' : 'Favorite'}
          aria-pressed={favorite}
          onClick={() => configure({ favorites: favorite ? favorites.filter((x) => x !== place) : [...favorites, place] })}
        >
          <Heart size={16} fill={favorite ? 'currentColor' : 'none'} />
        </button>
      </div>
      {place === 3 && style === 'earth' && (
        <Select
          aria-label={zh ? '西湖取景' : 'West Lake view'}
          value={Number(lake)}
          onChange={(e) => configure({ lake: e.target.value === '1' })}
        >
          <option value="0">{zh ? '雷峰夕照' : 'Leifeng at sunset'}</option>
          <option value="1">{zh ? '三潭印月' : 'Three Pools Mirroring the Moon'}</option>
        </Select>
      )}
    </>
  )
}

function Weather() {
  const { time, weather } = useScenery()
  const zh = useChinese()
  const current = time ?? minutes()
  const [draft, setDraft] = useState<number>()
  const value = draft ?? current
  const label = [Math.floor(value / 60), value % 60].map((n) => String(n).padStart(2, '0')).join(':')
  return (
    <>
      <div className="flex items-center gap-2">
        <output className="text-small tabular-nums">{label}</output>
        <input
          type="range"
          aria-label={zh ? '模拟时间' : 'Simulated time'}
          aria-valuetext={label}
          className="min-w-0 flex-1 accent-ink"
          min="0"
          max="1435"
          step="5"
          value={value}
          onChange={(e) => setDraft(Number(e.target.value))}
          onPointerUp={(e) => {
            configure({ time: Number(e.currentTarget.value) })
            setDraft(undefined)
          }}
          onKeyUp={(e) => {
            configure({ time: Number(e.currentTarget.value) })
            setDraft(undefined)
          }}
          onBlur={() => setDraft(undefined)}
        />
        <button
          className="rounded-full bg-surface px-3 py-1 text-small aria-pressed:bg-ink aria-pressed:text-ink-fg"
          aria-pressed={time === null}
          onClick={() => configure({ time: time === null ? current : null })}
        >
          {zh ? '现在' : 'Live'}
        </button>
      </div>
      <Select
        value={weather}
        aria-label={zh ? '模拟天气' : 'Simulated weather'}
        onChange={(e) => configure({ weather: Number(e.target.value) })}
      >
        {(zh ? ['晴', '雾', '小雨'] : ['Clear', 'Fog', 'Light rain']).map((w, i) => (
          <option value={i} key={w}>
            {w}
          </option>
        ))}
      </Select>
    </>
  )
}

export function ScenerySettings() {
  const zh = useChinese()
  const { style, density, reduce, since } = useScenery()
  const choices = [
    ['default', zh ? '默认' : 'Default', zh ? '无背景图' : 'No wallpaper'],
    ['horizon', zh ? '远方 · Horizon' : 'Horizon', zh ? '动态插画' : 'Dynamic illustrations'],
    ['earth', zh ? '人间 · Earth' : 'Earth', zh ? 'AI 写实' : 'AI landscapes'],
  ] as const
  return (
    <div className="flex flex-col gap-4">
      <Field label={zh ? '风景主题' : 'Scenery theme'}>
        <div className="grid grid-cols-3 gap-2">
          {choices.map(([k, name, description]) => {
            const active = k === style
            return (
              <button
                key={k}
                type="button"
                aria-pressed={active}
                onClick={() => chooseScenery(k)}
                className={cn(
                  'flex min-w-0 flex-col rounded-2xl p-2 text-left focus-visible:ring-3 focus-visible:ring-focus',
                  active ? 'bg-selected' : 'hover:bg-hover',
                )}
              >
                <div className="relative aspect-[2/1] w-full overflow-hidden rounded-xl bg-surface">
                  {k === 'default' ? (
                    <div aria-hidden className="absolute inset-0 rounded-xl border border-line bg-canvas" />
                  ) : <Landscape style={k} />}
                </div>
                <div className="mt-2 flex items-center gap-1 px-1 text-ui font-semibold text-fg">
                  {name}
                  {active && <Check size={15} className="shrink-0 text-ink" />}
                </div>
                <div className="px-1 text-small text-fg-muted">{description}</div>
              </button>
            )
          })}
        </div>
      </Field>
      {style !== 'default' && (
        <>
          <Field label={zh ? '风景浓度' : 'Scenery intensity'}>
            <Select value={density} className="max-w-60" onChange={(e) => configure({ density: Number(e.target.value) })}>
              {(zh ? ['轻柔', '自然', '沉浸'] : ['Soft', 'Natural', 'Immersive']).map((n, i) => (
                <option key={n} value={i + 1}>{n}</option>
              ))}
            </Select>
          </Field>
          <div className="flex max-w-80 flex-col gap-2">
            <Destination />
            {style === 'horizon' && <Weather />}
          </div>
          {(
            [
              ['auto', zh ? '自动旅行 · 每 4 天一站' : 'Travel every four days'],
              ['reduce', zh ? '减少动态效果' : 'Reduce motion'],
            ] as const
          ).map(([key, label]) => (
            <div className="flex items-center justify-between gap-2 text-ui" key={key}>
              {label}
              <Switch
                label={label}
                checked={key === 'auto' ? !!since : reduce}
                onChange={(on) => configure(key === 'auto' ? { since: on ? Date.now() : null } : { reduce: on })}
              />
            </div>
          ))}
        </>
      )}
    </div>
  )
}

export function LocationButton() {
  const zh = useChinese()
  const { place, style } = useScenery()
  const id = useId()
  const menu = useRef<HTMLDivElement>(null)
  const [gallery, setGallery] = useState(false)
  if (style === 'default') return null
  const name = places[place]![zh ? 0 : 1].split(' · ')[zh ? 1 : 0]
  const settings = zh ? '主题设置' : 'Theme settings'
  return (
    <>
      <button
        type="button"
        className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-canvas px-2.5 text-small font-medium text-fg shadow-sm hover:bg-ground"
        aria-label={name}
        popoverTarget={id}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          if (menu.current)
            Object.assign(menu.current.style, {
              top: rect.bottom + 6 + 'px',
              left: Math.max(8, Math.min(rect.right - 300, innerWidth - 308)) + 'px',
            })
        }}
      >
        <MapPin size={14} />
        <span className="hidden @2xl:inline">{name}</span>
      </button>
      {createPortal(
        <div
          id={id}
          popover="auto"
          ref={menu}
          data-overlay=""
          role="dialog"
          aria-label={name}
          className="fixed inset-auto m-0 max-h-[80vh] w-75 overflow-auto rounded-3xl bg-raised p-4 text-fg shadow-lg"
        >
          <div className="flex flex-col gap-3">
            <Destination />
            {style === 'horizon' && <Weather />}
            <div className="flex justify-between">
              <Button
                size="sm"
                icon={<Expand size={14} />}
                onClick={() => {
                  menu.current?.hidePopover()
                  setGallery(true)
                }}
              >
                {zh ? '只看风景' : 'View scenery'}
              </Button>
              <Button size="sm" icon={<ArrowRight size={14} />} onClick={() => travel(place + 1)}>
                {zh ? '下一站' : 'Next'}
              </Button>
            </div>
            <Button
              variant="ghost"
              size="sm"
              icon={<Palette size={14} />}
              onClick={() => {
                menu.current?.hidePopover()
                go({ kind: 'settings', tab: 'appearance' })
              }}
            >
              {settings}
            </Button>
          </div>
        </div>,
        document.body,
      )}
      {gallery &&
        createPortal(
          <dialog
            data-overlay=""
            aria-label={name}
            ref={(el) => {
              if (el && !el.open) el.showModal()
            }}
            onClose={() => setGallery(false)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') travel(place + 1)
              if (e.key === 'ArrowLeft') travel(place - 1)
            }}
            className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden bg-canvas text-fg"
          >
            <Landscape style={style} />
            <button
              aria-label={zh ? '返回' : 'Back'}
              className="absolute top-5 right-5 rounded-full bg-canvas p-3"
              onClick={() => setGallery(false)}
            >
              <X size={18} />
            </button>
            <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-canvas p-1 text-ui">
              <button aria-label={zh ? '上一站' : 'Previous'} className="p-2" onClick={() => travel(place - 1)}>
                <ChevronLeft size={18} />
              </button>
              {name}
              <button aria-label={zh ? '下一站' : 'Next'} className="p-2" onClick={() => travel(place + 1)}>
                <ChevronRight size={18} />
              </button>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  )
}
