import type { ReactNode } from 'react'

type SettingsLayoutProps = {
  nav: ReactNode
  title: string
  children: ReactNode
}

export const SettingsLayout = ({ nav, title, children }: SettingsLayoutProps) => (
  <div className="flex h-full bg-canvas">
    {nav}
    <main className="flex min-w-0 flex-1 flex-col overflow-y-auto px-8 pt-6 pb-6">
      <h1 className="mb-2 font-display text-[20px] font-semibold tracking-[-0.01em] text-text">
        {title}
      </h1>
      {children}
    </main>
  </div>
)
