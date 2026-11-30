import { useEffect, useState } from 'react'
import { Pencil, X } from 'lucide-react'
import { useT } from '@/lib/i18n'
import { acceleratorFromEvent, shortcutParts } from '@/lib/shortcut'
import { IconButton, Kbd, Tooltip } from '@/ui/atoms'
import { cn } from '@/lib/cn'

type ShortcutFieldProps = {
  value: string
  label: string
  onChange: (accelerator: string) => void
}

export const ShortcutField = ({ value, label, onChange }: ShortcutFieldProps) => {
  const t = useT()
  const [recording, setRecording] = useState(false)

  useEffect(() => {
    if (!recording) return
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault()
      if (event.key === 'Escape') return setRecording(false)
      const accelerator = acceleratorFromEvent(event)
      if (accelerator) {
        setRecording(false)
        onChange(accelerator)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [recording, onChange])

  const parts = shortcutParts(value)

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label={`${label}: ${parts.join(' ') || t('settings.shortcutNone')}`}
        onClick={() => setRecording((r) => !r)}
        onBlur={() => setRecording(false)}
        className={cn(
          'group flex h-9 min-w-40 items-center justify-between gap-3 rounded-control border bg-canvas pr-2 pl-1.5 transition-colors duration-100',
          recording
            ? 'border-brand ring-2 ring-brand/25'
            : 'border-line-strong hover:border-text-muted',
        )}
      >
        <span className="flex items-center gap-1">
          {recording ? (
            <span className="px-1.5 text-[13px] text-text">{t('settings.shortcutPress')}</span>
          ) : parts.length ? (
            parts.map((part) => <Kbd key={part}>{part}</Kbd>)
          ) : (
            <span className="px-1.5 text-[13px] text-text-muted">{t('settings.shortcutNone')}</span>
          )}
        </span>
        {!recording && (
          <Pencil className="size-3.5 text-text-muted transition-colors group-hover:text-text" />
        )}
      </button>
      <Tooltip content={t('settings.shortcutClear')}>
        <IconButton
          label={t('settings.shortcutClear')}
          onClick={() => onChange('')}
          className={cn('size-9 [&_svg]:size-4', !value && 'invisible')}
        >
          <X />
        </IconButton>
      </Tooltip>
    </div>
  )
}
