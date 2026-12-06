import { forwardRef } from 'react'
import {
  Archive,
  ChevronsDown,
  Circle,
  Copy,
  Download,
  Film,
  Grid3x3,
  MoveUpRight,
  Pencil,
  Pin,
  ScanText,
  Slash,
  Square,
  Type,
  Undo2,
  X,
} from 'lucide-react'
import { useT } from '@/lib/i18n'
import type { FinishAction } from '@/lib/ipc'
import { Button, Tooltip } from '@/ui/atoms'
import { ColorPicker, FillPicker, InkPicker, StrokePicker, ToolButton } from '@/ui/molecules'
import type { StrokeSize } from '@/ui/tokens'
import type { Fill, Tool } from '@/windows/overlay/shapes'

const StepIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
    <circle cx="12" cy="12" r="9" />
    <path d="M10.5 9.5 12.5 8v8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const tools: Array<{ tool: Tool; key: string; icon: React.ReactNode }> = [
  { tool: 'rect', key: 'R', icon: <Square /> },
  { tool: 'ellipse', key: 'E', icon: <Circle /> },
  { tool: 'line', key: 'L', icon: <Slash /> },
  { tool: 'arrow', key: 'A', icon: <MoveUpRight /> },
  { tool: 'pen', key: 'P', icon: <Pencil /> },
  { tool: 'blur', key: 'B', icon: <Grid3x3 /> },
  { tool: 'text', key: 'T', icon: <Type /> },
  { tool: 'step', key: 'N', icon: <StepIcon /> },
]

const Divider = () => <span className="mx-1 h-5 w-px shrink-0 bg-hud-line" aria-hidden />

type ToolbarProps = {
  scrollMode: boolean
  recordMode: boolean
  tool: Tool | null
  color: string
  stroke: StrokeSize
  fill: Fill | null
  recent: string[]
  canUndo: boolean
  onTool: (tool: Tool | null) => void
  onColor: (color: string) => void
  onStroke: (stroke: StrokeSize) => void
  onFill: (fill: Fill) => void
  onUndo: () => void
  onAction: (action: FinishAction) => void
  onScroll: () => void
  onRecord: () => void
  onCancel: () => void
  onPickColor: () => void
  style?: React.CSSProperties
}

export const Toolbar = forwardRef<HTMLDivElement, ToolbarProps>(
  (
    {
      scrollMode,
      recordMode,
      tool,
      color,
      stroke,
      fill,
      recent,
      canUndo,
      onTool,
      onColor,
      onStroke,
      onFill,
      onUndo,
      onAction,
      onScroll,
      onRecord,
      onCancel,
      onPickColor,
      style,
    },
    ref,
  ) => {
    const t = useT()

    return (
      <div
        ref={ref}
        role="toolbar"
        aria-label="Captu"
        onMouseDown={(event) => event.stopPropagation()}
        className="absolute z-40 flex items-center gap-0.5 rounded-panel border border-hud-line bg-hud p-1 shadow-float"
        style={style}
      >
        {scrollMode || recordMode ? (
          <>
            <ToolButton label={t('action.cancel')} hint="Esc" onClick={onCancel}>
              <X />
            </ToolButton>
            <Button
              variant="hud-primary"
              icon={recordMode ? <Film className="size-4" /> : <ChevronsDown className="size-4" />}
              onClick={recordMode ? onRecord : onScroll}
              className="ml-0.5"
            >
              {recordMode ? t('action.record') : t('action.scroll')}
            </Button>
          </>
        ) : (
          <>
            {tools.map((item) => (
              <ToolButton
                key={item.tool}
                label={t(`tool.${item.tool}`)}
                hint={item.key}
                active={tool === item.tool}
                onClick={() => onTool(tool === item.tool ? null : item.tool)}
              >
                {item.icon}
              </ToolButton>
            ))}
            <Divider />
            <InkPicker
              value={color}
              label={t('tool.ink')}
              pickLabel={t('overlay.pickColor')}
              recentLabel={t('overlay.recentColors')}
              recent={recent}
              onChange={onColor}
              onPickFromScreen={onPickColor}
            />
            <StrokePicker value={stroke} onChange={onStroke} label={t('tool.stroke')} />
            {fill && <FillPicker value={fill} onChange={onFill} label={t(`tool.fill.${fill}`)} />}
            <ColorPicker value={color} onChange={onColor} label={t('tool.color')} />
            <Divider />
            <ToolButton label={t('action.undo')} hint="Ctrl+Z" onClick={onUndo}>
              <Undo2 className={canUndo ? undefined : 'opacity-40'} />
            </ToolButton>
            <ToolButton label={t('action.ocr')} onClick={() => onAction('ocr')}>
              <ScanText />
            </ToolButton>
            <Divider />
            <ToolButton label={t('action.cancel')} hint="Esc" onClick={onCancel}>
              <X />
            </ToolButton>
            <ToolButton label={t('action.record')} hint="G" onClick={onRecord}>
              <Film />
            </ToolButton>
            <ToolButton label={t('action.pin')} onClick={() => onAction('pin')}>
              <Pin />
            </ToolButton>
            <ToolButton label={t('action.stash')} hint="Q" onClick={() => onAction('stash')}>
              <Archive />
            </ToolButton>
            <ToolButton label={t('action.save')} hint="Ctrl+S" onClick={() => onAction('save')}>
              <Download />
            </ToolButton>
            <Tooltip
              content={
                <>
                  {t('action.copy')}
                  <span className="font-mono text-[11px] text-hud-muted">Enter</span>
                </>
              }
            >
              <Button
                variant="hud-primary"
                icon={<Copy className="size-4" />}
                onClick={() => onAction('copy')}
                className="ml-0.5"
              >
                {t('action.copy')}
              </Button>
            </Tooltip>
          </>
        )}
      </div>
    )
  },
)
