export const SizeBadge = ({ width, height }: { width: number; height: number }) => (
  <span className="rounded-[6px] bg-ink/90 px-1.5 py-0.5 font-mono text-[11px] leading-4 text-white tabular-nums">
    {Math.round(width)} × {Math.round(height)}
  </span>
)
