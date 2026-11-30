import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export const Kbd = ({ children, className }: { children: ReactNode; className?: string }) => (
  <kbd
    className={cn(
      'inline-flex h-6 min-w-6 items-center justify-center rounded-[6px] border border-b-2 border-line-strong bg-canvas px-1.5 font-mono text-[12px] text-text',
      className,
    )}
  >
    {children}
  </kbd>
)
