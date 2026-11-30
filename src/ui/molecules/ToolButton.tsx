import type { ReactNode } from 'react'
import { IconButton, Tooltip } from '@/ui/atoms'

type ToolButtonProps = {
  label: string
  hint?: string
  active?: boolean
  onClick: () => void
  children: ReactNode
}

export const ToolButton = ({ label, hint, active, onClick, children }: ToolButtonProps) => (
  <Tooltip
    content={
      <>
        {label}
        {hint && <span className="font-mono text-[11px] text-hud-muted">{hint}</span>}
      </>
    }
  >
    <IconButton tone="hud" label={label} active={active} onClick={onClick}>
      {children}
    </IconButton>
  </Tooltip>
)
