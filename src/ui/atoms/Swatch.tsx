import { cn } from '@/lib/cn'

type SwatchProps = {
  color: string
  selected: boolean
  label: string
  onSelect: () => void
}

export const Swatch = ({ color, selected, label, onSelect }: SwatchProps) => (
  <button
    type="button"
    aria-label={label}
    aria-pressed={selected}
    onClick={onSelect}
    className="flex size-6 items-center justify-center rounded-full"
  >
    <span
      className={cn(
        'block size-3.5 rounded-full transition-shadow duration-100',
        selected
          ? 'shadow-[0_0_0_2px_var(--color-hud),0_0_0_3.5px_#fff]'
          : 'shadow-[inset_0_0_0_1px_rgb(255_255_255/0.18)]',
      )}
      style={{ background: color }}
    />
  </button>
)
