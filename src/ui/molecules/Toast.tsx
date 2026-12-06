import type { ReactNode } from 'react'

export const Toast = ({ icon, children }: { icon?: ReactNode; children: ReactNode }) => (
  <div
    role="status"
    className="flex animate-toast items-center gap-2 rounded-panel border border-hud-line bg-hud px-3.5 py-2.5 text-[13px] text-hud-strong shadow-float [&_svg]:size-4"
  >
    {icon}
    {children}
  </div>
)
