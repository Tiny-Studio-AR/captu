import type { Rect } from '@/windows/overlay/shapes'
import { SizeBadge } from '@/ui/molecules'

export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

const handles: Array<{ id: Handle; style: React.CSSProperties; cursor: string }> = [
  { id: 'nw', style: { left: 0, top: 0 }, cursor: 'nwse-resize' },
  { id: 'n', style: { left: '50%', top: 0 }, cursor: 'ns-resize' },
  { id: 'ne', style: { left: '100%', top: 0 }, cursor: 'nesw-resize' },
  { id: 'e', style: { left: '100%', top: '50%' }, cursor: 'ew-resize' },
  { id: 'se', style: { left: '100%', top: '100%' }, cursor: 'nwse-resize' },
  { id: 's', style: { left: '50%', top: '100%' }, cursor: 'ns-resize' },
  { id: 'sw', style: { left: 0, top: '100%' }, cursor: 'nesw-resize' },
  { id: 'w', style: { left: 0, top: '50%' }, cursor: 'ew-resize' },
]

type SelectionFrameProps = {
  rect: Rect
  pixelWidth: number
  pixelHeight: number
  editable: boolean
  movable: boolean
  onHandleDown: (handle: Handle, event: React.MouseEvent) => void
  onMoveDown: (event: React.MouseEvent) => void
}

export const SelectionFrame = ({
  rect,
  pixelWidth,
  pixelHeight,
  editable,
  movable,
  onHandleDown,
  onMoveDown,
}: SelectionFrameProps) => (
  <div
    className="absolute z-10"
    style={{
      left: rect.x,
      top: rect.y,
      width: rect.width,
      height: rect.height,
      boxShadow: '0 0 0 9999px rgb(10 10 14 / 0.5)',
      outline: '1px solid rgb(255 255 255 / 0.9)',
      cursor: movable ? 'move' : undefined,
      pointerEvents: movable ? 'auto' : 'none',
    }}
    onMouseDown={movable ? onMoveDown : undefined}
  >
    <div
      className="pointer-events-none absolute left-0 -translate-y-full pb-1.5"
      style={rect.y < 28 ? { top: 6, left: 6, transform: 'none' } : undefined}
    >
      <SizeBadge width={pixelWidth} height={pixelHeight} />
    </div>
    {editable &&
      handles.map((h) => (
        <span
          key={h.id}
          onMouseDown={(event) => {
            event.stopPropagation()
            onHandleDown(h.id, event)
          }}
          className="pointer-events-auto absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[3px] bg-white shadow-[0_0_0_1px_#16161D]"
          style={{ ...h.style, cursor: h.cursor }}
        />
      ))}
  </div>
)
