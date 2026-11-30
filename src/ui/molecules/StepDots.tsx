import { cn } from '@/lib/cn'

export const StepDots = ({ count, current }: { count: number; current: number }) => (
  <div className="flex gap-1.5" aria-hidden>
    {Array.from({ length: count }, (_, i) => (
      <span
        key={i}
        className={cn(
          'h-1 rounded-full transition-all duration-200',
          i === current ? 'w-6 bg-brand' : 'w-3 bg-line-strong',
        )}
      />
    ))}
  </div>
)
