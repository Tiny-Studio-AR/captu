import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { getCurrentWindow, LogicalSize } from '@tauri-apps/api/window'
import { useT } from '@/lib/i18n'
import { assetUrl, ipc } from '@/lib/ipc'

export const PinWindow = () => {
  const t = useT()
  const id = new URLSearchParams(location.search).get('id')
  const [src] = useState(() => assetUrl(`pin/${id}`))
  const base = useRef<{ width: number; height: number } | null>(null)
  const zoom = useRef(1)
  const [percent, setPercent] = useState<number | null>(null)
  const hideTimer = useRef(0)

  useEffect(() => {
    base.current = { width: window.innerWidth, height: window.innerHeight }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') ipc.pinClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const onWheel = (event: React.WheelEvent) => {
    if (!base.current) return
    zoom.current = Math.min(4, Math.max(0.2, zoom.current * (event.deltaY < 0 ? 1.1 : 1 / 1.1)))
    const { width, height } = base.current
    getCurrentWindow().setSize(
      new LogicalSize(Math.round(width * zoom.current), Math.round(height * zoom.current)),
    )
    setPercent(Math.round(zoom.current * 100))
    window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setPercent(null), 900)
  }

  return (
    <div
      className="group relative size-full cursor-move overflow-hidden bg-ink"
      onMouseDown={(event) => {
        if (event.button === 0 && event.detail === 1) getCurrentWindow().startDragging()
      }}
      onDoubleClick={() => ipc.pinClose()}
      onWheel={onWheel}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className="pointer-events-none size-full object-fill"
      />
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_0_1px_rgb(255_59_48/0.9)]" />
      <button
        type="button"
        aria-label={t('pin.close')}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={() => ipc.pinClose()}
        className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-[6px] bg-hud text-white opacity-0 transition-opacity duration-100 group-hover:opacity-100"
      >
        <X className="size-3.5" />
      </button>
      {percent !== null && (
        <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-[6px] bg-hud px-1.5 py-0.5 font-mono text-[11px] text-white tabular-nums">
          {percent}%
        </span>
      )}
    </div>
  )
}
