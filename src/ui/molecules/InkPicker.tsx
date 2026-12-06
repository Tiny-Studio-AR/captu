import { useEffect, useRef, useState } from 'react'
import { Pipette } from 'lucide-react'
import { Popover } from 'radix-ui'
import { hexToHsv, hsvToHex, normalizeHex, type Hsv } from '@/lib/color'
import { IconButton, Tooltip } from '@/ui/atoms'

type InkPickerProps = {
  value: string
  label: string
  pickLabel: string
  recentLabel: string
  recent: string[]
  onChange: (color: string) => void
  onPickFromScreen: () => void
}

const InkIcon = ({ color }: { color: string }) => (
  <svg viewBox="0 0 24 24" fill="none">
    <g transform="rotate(45 12 12)">
      <rect x="9" y="0.5" width="6" height="8" rx="3" fill="currentColor" />
      <rect x="6" y="7.5" width="12" height="3.5" rx="0.75" fill="currentColor" />
      <rect
        x="10.1"
        y="11"
        width="3.8"
        height="11.5"
        rx="1.9"
        fill={color}
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </g>
  </svg>
)

const useDrag = (onMove: (x: number, y: number) => void) => {
  const ref = useRef<HTMLDivElement>(null)
  const start = (event: React.PointerEvent) => {
    const el = ref.current
    if (!el) return
    el.setPointerCapture(event.pointerId)
    const update = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect()
      onMove(
        Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
        Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
      )
    }
    update(event)
    const move = (e: PointerEvent) => update(e)
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }
  return { ref, start }
}

export const InkPicker = ({
  value,
  label,
  pickLabel,
  recentLabel,
  recent,
  onChange,
  onPickFromScreen,
}: InkPickerProps) => {
  const [open, setOpen] = useState(false)
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value))
  const [draft, setDraft] = useState(value)

  useEffect(() => {
    if (!open) return
    setHsv(hexToHsv(value))
    setDraft(value)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const apply = (next: Hsv) => {
    setHsv(next)
    const hex = hsvToHex(next)
    setDraft(hex)
    onChange(hex)
  }

  const area = useDrag((x, y) => apply({ ...hsv, s: x, v: 1 - y }))
  const hue = useDrag((x) => apply({ ...hsv, h: x * 360 }))
  const pure = hsvToHex({ h: hsv.h, s: 1, v: 1 })

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Tooltip content={label}>
        <Popover.Trigger asChild>
          <IconButton tone="hud" label={label} active={open}>
            <InkIcon color={value} />
          </IconButton>
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content
          side="top"
          sideOffset={10}
          onMouseDown={(event) => event.stopPropagation()}
          className="z-50 flex w-[220px] flex-col gap-3 rounded-panel border border-hud-line bg-hud p-3 shadow-float"
        >
          <div
            ref={area.ref}
            onPointerDown={area.start}
            className="relative h-32 cursor-crosshair touch-none overflow-hidden rounded-control"
            style={{
              background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pure})`,
            }}
          >
            <span
              className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.4)]"
              style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: value }}
            />
          </div>
          <div
            ref={hue.ref}
            onPointerDown={hue.start}
            className="relative h-3 cursor-pointer touch-none rounded-full"
            style={{
              background: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)',
            }}
          >
            <span
              className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.4)]"
              style={{ left: `${(hsv.h / 360) * 100}%`, background: pure }}
            />
          </div>
          <div className="flex items-center gap-2">
            <span
              className="size-7 shrink-0 rounded-control shadow-[inset_0_0_0_1px_rgb(255_255_255/0.15)]"
              style={{ background: value }}
            />
            <input
              value={draft}
              spellCheck={false}
              aria-label="Hex"
              onChange={(event) => {
                setDraft(event.target.value)
                const hex = normalizeHex(event.target.value)
                if (hex) {
                  setHsv(hexToHsv(hex))
                  onChange(hex)
                }
              }}
              onKeyDown={(event) => event.stopPropagation()}
              className="h-7 min-w-0 flex-1 rounded-control border border-hud-line bg-hud-raised px-2 font-mono text-[12px] text-hud-strong uppercase outline-none focus:border-hud-muted"
            />
            <Tooltip content={pickLabel}>
              <IconButton
                tone="hud"
                label={pickLabel}
                className="size-7 [&_svg]:size-4"
                onClick={() => {
                  setOpen(false)
                  onPickFromScreen()
                }}
              >
                <Pipette />
              </IconButton>
            </Tooltip>
          </div>
          {recent.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-hud-muted">{recentLabel}</span>
              <div className="flex gap-1.5">
                {recent.map((color) => (
                  <button
                    key={color}
                    type="button"
                    title={color}
                    aria-label={color}
                    onClick={() => {
                      setHsv(hexToHsv(color))
                      setDraft(color)
                      onChange(color)
                    }}
                    className="size-5 rounded-[5px] shadow-[inset_0_0_0_1px_var(--color-hud-line)] transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-white"
                    style={{ background: color }}
                  />
                ))}
              </div>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
