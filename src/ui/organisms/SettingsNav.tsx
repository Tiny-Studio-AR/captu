import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Credit, Logo } from '@/ui/molecules'

export type NavItem<T extends string> = { id: T; label: string; icon: ReactNode }

type SettingsNavProps<T extends string> = {
  items: NavItem<T>[]
  value: T
  onChange: (id: T) => void
}

export const SettingsNav = <T extends string>({ items, value, onChange }: SettingsNavProps<T>) => (
  <nav className="flex h-full w-[200px] shrink-0 flex-col border-r border-line bg-sidebar px-3 pt-5 pb-4">
    <div className="px-2 pb-6">
      <Logo height={32} />
    </div>
    <ul className="flex flex-col gap-0.5">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            aria-current={value === item.id ? 'page' : undefined}
            onClick={() => onChange(item.id)}
            className={cn(
              'flex h-9 w-full items-center gap-2.5 rounded-control px-2.5 text-[13px] transition-colors duration-100 [&_svg]:size-4 [&_svg]:stroke-[1.75]',
              value === item.id
                ? 'bg-subtle text-text'
                : 'text-text-soft hover:bg-subtle/60 hover:text-text',
            )}
          >
            {item.icon}
            {item.label}
          </button>
        </li>
      ))}
    </ul>
    <div className="mt-auto border-t border-line px-2 pt-4">
      <Credit />
    </div>
  </nav>
)
