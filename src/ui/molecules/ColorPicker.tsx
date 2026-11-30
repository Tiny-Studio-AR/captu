import { Swatch } from '@/ui/atoms'
import { markColors } from '@/ui/tokens'

type ColorPickerProps = {
  value: string
  onChange: (color: string) => void
  label: string
}

export const ColorPicker = ({ value, onChange, label }: ColorPickerProps) => (
  <div role="group" aria-label={label} className="flex items-center gap-0.5 px-1">
    {markColors.map((color) => (
      <Swatch
        key={color}
        color={color}
        label={`${label} ${color}`}
        selected={value === color}
        onSelect={() => onChange(color)}
      />
    ))}
  </div>
)
