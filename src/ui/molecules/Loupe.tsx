import { useEffect, useRef } from 'react'

const CELLS = 11
const CELL = 14
const SIZE = CELLS * CELL

type LoupeProps = {
  source: HTMLCanvasElement | null
  x: number
  y: number
  hex: string
  left: number
  top: number
  copyHint: string
}

export const Loupe = ({ source, x, y, hex, left, top, copyHint }: LoupeProps) => {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !source) return
    const ctx = canvas.getContext('2d')!
    const half = Math.floor(CELLS / 2)
    ctx.imageSmoothingEnabled = false
    ctx.fillStyle = '#16161D'
    ctx.fillRect(0, 0, SIZE, SIZE)
    ctx.drawImage(source, x - half, y - half, CELLS, CELLS, 0, 0, SIZE, SIZE)
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.lineWidth = 1
    for (let i = 1; i < CELLS; i++) {
      ctx.beginPath()
      ctx.moveTo(i * CELL + 0.5, 0)
      ctx.lineTo(i * CELL + 0.5, SIZE)
      ctx.moveTo(0, i * CELL + 0.5)
      ctx.lineTo(SIZE, i * CELL + 0.5)
      ctx.stroke()
    }
    ctx.strokeStyle = '#FF3B30'
    ctx.lineWidth = 2
    ctx.strokeRect(half * CELL + 1, half * CELL + 1, CELL - 2, CELL - 2)
  }, [source, x, y])

  return (
    <div
      className="pointer-events-none absolute z-30 w-[154px] overflow-hidden rounded-panel border border-hud-line bg-hud shadow-float"
      style={{ left, top }}
    >
      <canvas ref={ref} width={SIZE} height={SIZE} className="block" />
      <div className="flex items-center justify-between gap-2 px-2 py-1.5 font-mono text-[11px] tabular-nums">
        <span className="whitespace-nowrap text-hud-muted">
          {x}, {y}
        </span>
        <span className="flex items-center gap-1.5 text-hud-strong">
          <span
            className="size-2.5 rounded-[3px] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]"
            style={{ background: hex }}
          />
          {hex}
        </span>
      </div>
      <div className="flex items-center gap-1.5 border-t border-hud-line px-2 py-1.5 text-[11px] text-hud-muted">
        <kbd className="rounded-[4px] border border-hud-line px-1 font-mono text-[10px] text-hud-strong">
          C
        </kbd>
        {copyHint}
      </div>
    </div>
  )
}
