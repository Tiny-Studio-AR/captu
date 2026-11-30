import type { ReactNode } from 'react'

type SettingRowProps = {
  label: string
  hint?: ReactNode
  error?: string
  children: ReactNode
}

export const SettingRow = ({ label, hint, error, children }: SettingRowProps) => (
  <div className="flex min-h-14 items-center justify-between gap-6 border-b border-line py-3 last:border-b-0">
    <div className="min-w-0">
      <div className="text-[14px] text-text">{label}</div>
      {hint && !error && <div className="mt-0.5 truncate text-[12px] text-text-muted">{hint}</div>}
      {error && <div className="mt-0.5 text-[12px] text-danger">{error}</div>}
    </div>
    <div className="flex shrink-0 items-center gap-2">{children}</div>
  </div>
)
