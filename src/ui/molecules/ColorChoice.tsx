import { Check } from 'lucide-react'
import { cn } from '@/lib/cn'
import { markColors } from '@/ui/tokens'

type ColorChoiceProps = {
  value: string
  onChange: (color: string) => void
  label: string
}

const light = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6
}

export const ColorChoice = ({ value, onChange, label }: ColorChoiceProps) => (
  <div role="radiogroup" aria-label={label} className="flex gap-2">
    {markColors.map((color) => {
      const selected = value.toUpperCase() === color
      return (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={selected}
          aria-label={color}
          onClick={() => onChange(color)}
          className={cn(
            'flex size-7 items-center justify-center rounded-full shadow-[inset_0_0_0_1px_rgb(128_128_128/0.45)] transition-shadow duration-100',
            selected && 'ring-2 ring-text ring-offset-2 ring-offset-canvas',
          )}
          style={{ background: color }}
        >
          {selected && (
            <Check
              className={cn('size-3.5 stroke-[2.5]', light(color) ? 'text-ink' : 'text-white')}
            />
          )}
        </button>
      )
    })}
  </div>
)
