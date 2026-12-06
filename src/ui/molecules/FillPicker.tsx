import { IconButton, Tooltip } from '@/ui/atoms'
import { fillOrder, type Fill } from '@/windows/overlay/shapes'

const opacity: Record<Fill, number> = { none: 0, soft: 0.35, solid: 1 }

type FillPickerProps = {
  value: Fill
  onChange: (fill: Fill) => void
  label: string
}

export const FillPicker = ({ value, onChange, label }: FillPickerProps) => (
  <Tooltip content={label}>
    <IconButton
      tone="hud"
      label={label}
      onClick={() => onChange(fillOrder[(fillOrder.indexOf(value) + 1) % fillOrder.length])}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
        <rect
          x="4.5"
          y="4.5"
          width="15"
          height="15"
          rx="3"
          fill="currentColor"
          fillOpacity={opacity[value]}
        />
      </svg>
    </IconButton>
  </Tooltip>
)
