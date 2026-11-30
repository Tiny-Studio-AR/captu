import { useEffect, useRef, useState } from 'react'
import { useT } from '@/lib/i18n'
import { acceleratorFromEvent, shortcutParts } from '@/lib/shortcut'
import { Kbd } from '@/ui/atoms'
import { cn } from '@/lib/cn'

type ShortcutFieldProps = {
  value: string
  label: string
  onChange: (accelerator: string) => void
}

export const ShortcutField = ({ value, label, onChange }: ShortcutFieldProps) => {
  const t = useT()
  const [recording, setRecording] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!recording) return
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault()
      if (event.key === 'Escape') return setRecording(false)
      if (event.key === 'Backspace' || event.key === 'Delete') {
        setRecording(false)
        return onChange('')
      }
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
    <button
      ref={ref}
      type="button"
      aria-label={`${label}: ${parts.join(' ') || t('settings.shortcutNone')}`}
      onClick={() => setRecording((r) => !r)}
      onBlur={() => setRecording(false)}
      className={cn(
        'flex h-9 min-w-36 items-center justify-end gap-1 rounded-control px-1.5 transition-colors duration-100',
        recording ? 'bg-subtle ring-2 ring-brand' : 'hover:bg-subtle',
      )}
    >
      {recording ? (
        <span className="px-1.5 text-[13px] text-text-soft">{t('settings.shortcutPress')}</span>
      ) : parts.length ? (
        parts.map((part) => <Kbd key={part}>{part}</Kbd>)
      ) : (
        <span className="px-1.5 text-[13px] text-text-muted">{t('settings.shortcutNone')}</span>
      )}
    </button>
  )
}
