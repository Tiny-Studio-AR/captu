import { ArrowUpRight } from 'lucide-react'
import { openUrl } from '@tauri-apps/plugin-opener'
import { useT } from '@/lib/i18n'

export const Credit = () => {
  const t = useT()
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] text-text-muted">{t('credit.by')}</span>
      <button
        type="button"
        onClick={() => openUrl('https://tinystudioar.com')}
        className="group flex w-fit items-center gap-1 rounded-[4px] text-[13px] font-medium text-text"
      >
        Tiny Studio
        <ArrowUpRight className="size-3.5 text-text-muted transition-transform duration-150 group-hover:-translate-y-px group-hover:translate-x-px" />
      </button>
    </div>
  )
}
