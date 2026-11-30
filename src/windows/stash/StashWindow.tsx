import { useCallback, useEffect, useRef, useState } from 'react'
import { Archive, Check, Copy, Download, NotebookPen, Pin, StickyNote, Trash2 } from 'lucide-react'
import { listen } from '@tauri-apps/api/event'
import { useT } from '@/lib/i18n'
import { assetUrl, ipc, type StashAction, type StashEntry } from '@/lib/ipc'
import { Button, IconButton, Tooltip } from '@/ui/atoms'

const timeLabel = (ms: number) =>
  new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

const NoteField = ({
  entry,
  placeholder,
  autoGrow = false,
}: {
  entry: StashEntry
  placeholder: string
  autoGrow?: boolean
}) => {
  const [value, setValue] = useState(entry.note)
  const timer = useRef(0)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      value={value}
      rows={autoGrow ? 3 : 1}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(event) => {
        const next = event.target.value
        setValue(next)
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => ipc.stashSetNote(entry.id, next), 250)
      }}
      onBlur={() => ipc.stashSetNote(entry.id, value)}
      className="block w-full resize-none overflow-hidden bg-transparent px-3 py-2 text-[13px] leading-relaxed text-text outline-none placeholder:text-text-muted"
    />
  )
}

const StashCard = ({
  entry,
  feedback,
  onAction,
}: {
  entry: StashEntry
  feedback: string | null
  onAction: (action: StashAction) => void
}) => {
  const t = useT()
  const isCapture = entry.width !== null
  const [src] = useState(() => (isCapture ? assetUrl(`stash/${entry.id}`) : ''))

  const actions: Array<{ action: StashAction; label: string; icon: React.ReactNode }> = isCapture
    ? [
        { action: 'copy', label: t('action.copy'), icon: <Copy /> },
        ...(entry.note
          ? [{ action: 'copy-note' as const, label: t('stash.copyNote'), icon: <StickyNote /> }]
          : []),
        { action: 'save', label: t('action.save'), icon: <Download /> },
        { action: 'pin', label: t('action.pin'), icon: <Pin /> },
        { action: 'remove', label: t('stash.remove'), icon: <Trash2 /> },
      ]
    : [
        { action: 'copy', label: t('stash.copyNote'), icon: <Copy /> },
        { action: 'remove', label: t('stash.remove'), icon: <Trash2 /> },
      ]

  return (
    <li className="overflow-hidden rounded-panel border border-line bg-canvas">
      {isCapture ? (
        <button
          type="button"
          onClick={() => onAction('copy')}
          aria-label={t('action.copy')}
          className="block aspect-[16/10] w-full overflow-hidden border-b border-line bg-subtle"
        >
          <img src={src} alt="" className="size-full object-contain" draggable={false} />
        </button>
      ) : (
        <div className="flex items-center gap-1.5 px-3 pt-2.5 text-[12px] text-text-muted [&_svg]:size-3.5">
          <NotebookPen />
          {t('note.title')}
        </div>
      )}
      <NoteField entry={entry} placeholder={t('stash.addNote')} autoGrow={!isCapture} />
      <div className="flex items-center justify-between gap-2 border-t border-line py-1 pr-1 pl-3">
        <div className="min-w-0 font-mono text-[11px] text-text-muted tabular-nums">
          {feedback ? (
            <span className="flex items-center gap-1 font-sans text-[12px] text-text">
              <Check className="size-3.5 text-[#34C759]" />
              {feedback}
            </span>
          ) : isCapture ? (
            <>
              {entry.width} × {entry.height} · {timeLabel(entry.created)}
            </>
          ) : (
            timeLabel(entry.created)
          )}
        </div>
        <div className="flex">
          {actions.map((item) => (
            <Tooltip key={item.action} content={item.label} side="bottom">
              <IconButton
                label={item.label}
                onClick={() => onAction(item.action)}
                className="size-7 [&_svg]:size-4"
              >
                {item.icon}
              </IconButton>
            </Tooltip>
          ))}
        </div>
      </div>
    </li>
  )
}

export const StashWindow = () => {
  const t = useT()
  const [entries, setEntries] = useState<StashEntry[]>([])
  const [feedback, setFeedback] = useState<{ id: number; message: string } | null>(null)
  const [allSaved, setAllSaved] = useState(false)

  const refresh = useCallback(() => ipc.stashList().then(setEntries), [])

  useEffect(() => {
    refresh()
    const off = listen('stash-changed', refresh)
    return () => {
      off.then((fn) => fn())
    }
  }, [refresh])

  const show = (id: number, message: string) => {
    setFeedback({ id, message })
    window.setTimeout(() => setFeedback((f) => (f?.id === id ? null : f)), 1400)
  }

  const act = async (entry: StashEntry, action: StashAction) => {
    await ipc.stashAction(entry.id, action)
    if (action === 'copy')
      show(entry.id, entry.width !== null ? t('stash.copied') : t('stash.noteCopied'))
    if (action === 'copy-note') show(entry.id, t('stash.noteCopied'))
    if (action === 'save') show(entry.id, t('stash.saved'))
  }

  const saveAll = async () => {
    await ipc.stashSaveAll()
    setAllSaved(true)
    window.setTimeout(() => setAllSaved(false), 1400)
  }

  const hasCaptures = entries.some((entry) => entry.width !== null)

  return (
    <div className="flex h-full flex-col bg-sidebar">
      <header className="flex items-center justify-between gap-2 border-b border-line bg-canvas px-3 py-2">
        <Button
          size="sm"
          variant="ghost"
          icon={<NotebookPen className="size-3.5" />}
          onClick={() => ipc.openNote()}
        >
          {t('stash.newNote')}
        </Button>
        {entries.length > 0 && (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => ipc.stashClear()}>
              {t('stash.clear')}
            </Button>
            {hasCaptures && (
              <Button
                size="sm"
                variant="primary"
                icon={allSaved ? <Check className="size-3.5" /> : <Download className="size-3.5" />}
                onClick={saveAll}
              >
                {allSaved ? t('stash.savedAll') : t('stash.saveAll')}
              </Button>
            )}
          </div>
        )}
      </header>
      {entries.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-10 text-center">
          <Archive className="mb-1 size-6 stroke-[1.5] text-text-muted" />
          <h1 className="text-[15px] font-semibold text-text">{t('stash.empty')}</h1>
          <p className="text-[13px] leading-relaxed text-text-muted">{t('stash.emptyHint')}</p>
        </div>
      ) : (
        <ul className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
          {entries.map((entry) => (
            <StashCard
              key={entry.id}
              entry={entry}
              feedback={feedback?.id === entry.id ? feedback.message : null}
              onAction={(action) => act(entry, action)}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
