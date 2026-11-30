import { useEffect, useRef, useState } from 'react'
import { NotebookPen, X } from 'lucide-react'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useT } from '@/lib/i18n'
import { ipc } from '@/lib/ipc'
import { Button } from '@/ui/atoms'

export const NoteWindow = () => {
  const t = useT()
  const [value, setValue] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)
  const valueRef = useRef(value)
  valueRef.current = value

  const close = async (save: boolean) => {
    if (save && valueRef.current.trim()) await ipc.stashAddNote(valueRef.current.trim())
    await ipc.closeNote()
  }

  useEffect(() => {
    requestAnimationFrame(() => ref.current?.focus())
  }, [])

  return (
    <div className="flex size-full flex-col border border-line bg-canvas">
      <div
        className="flex h-9 shrink-0 cursor-move items-center justify-between border-b border-line pr-1 pl-3"
        onMouseDown={(event) => {
          if (event.button === 0 && event.target === event.currentTarget)
            getCurrentWindow().startDragging()
        }}
      >
        <span className="pointer-events-none flex items-center gap-1.5 text-[12px] text-text-soft [&_svg]:size-3.5">
          <NotebookPen className="text-brand" />
          {t('note.title')}
        </span>
        <button
          type="button"
          aria-label={t('pin.close')}
          onClick={() => close(true)}
          className="flex size-7 items-center justify-center rounded-[6px] text-text-muted hover:bg-subtle hover:text-text"
        >
          <X className="size-4" />
        </button>
      </div>
      <textarea
        ref={ref}
        value={value}
        placeholder={t('note.placeholder')}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault()
            close(true)
          } else if (event.key === 'Escape') {
            close(true)
          }
        }}
        className="flex-1 resize-none bg-transparent px-3 py-2.5 text-[14px] leading-relaxed text-text outline-none placeholder:text-text-muted"
      />
      <div className="flex h-11 shrink-0 items-center justify-between border-t border-line pr-2 pl-3">
        <span className="font-mono text-[11px] text-text-muted">{t('note.hint')}</span>
        <Button size="sm" variant="primary" onClick={() => close(true)} disabled={!value.trim()}>
          {t('note.save')}
        </Button>
      </div>
    </div>
  )
}
