import { IconButton, Tooltip } from '@/ui/atoms'
import type { StrokeSize } from '@/ui/tokens'

const order: StrokeSize[] = ['s', 'm', 'l']
const dot: Record<StrokeSize, number> = { s: 4, m: 7, l: 10 }

type StrokePickerProps = {
  value: StrokeSize
  onChange: (size: StrokeSize) => void
  label: string
}

export const StrokePicker = ({ value, onChange, label }: StrokePickerProps) => (
  <Tooltip content={label}>
    <IconButton
      tone="hud"
      label={label}
      onClick={() => onChange(order[(order.indexOf(value) + 1) % order.length])}
    >
      <span
        className="block rounded-full bg-current"
        style={{ width: dot[value], height: dot[value] }}
      />
    </IconButton>
  </Tooltip>
)
