import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Archive,
  Check,
  Download,
  Film,
  FolderOpen,
  NotebookPen,
  PanelBottom,
  ScrollText,
} from 'lucide-react'
import { emitTo } from '@tauri-apps/api/event'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { useT, type MessageKey } from '@/lib/i18n'
import { ipc } from '@/lib/ipc'

type Payload = { id: number; kind: string; detail: string | null }

const DURATION = 2600

const content: Record<string, { icon: React.ReactNode; title: MessageKey; body: MessageKey }> = {
  copied: {
    icon: <Check className="text-[#34C759]" />,
    title: 'toast.copied',
    body: 'toast.copiedBody',
  },
  saved: { icon: <FolderOpen />, title: 'toast.saved', body: 'toast.savedBody' },
  stashed: { icon: <Archive />, title: 'toast.stashed', body: 'toast.stashedBody' },
  noted: { icon: <NotebookPen />, title: 'toast.noted', body: 'toast.stashedBody' },
  scrolled: { icon: <ScrollText />, title: 'toast.scrolled', body: 'toast.scrolledBody' },
  gif: { icon: <Film />, title: 'toast.gif', body: 'toast.gifBody' },
  tray: { icon: <PanelBottom />, title: 'toast.tray', body: 'toast.trayBody' },
  update: { icon: <Download />, title: 'toast.update', body: 'toast.updateBody' },
}

export const ToastWindow = () => {
  const t = useT()
  const [toast, setToast] = useState<Payload | null>(null)
  const [visible, setVisible] = useState(false)
  const timer = useRef(0)

  const hide = useCallback(() => {
    setVisible(false)
    window.setTimeout(() => invoke('toast_hide'), 160)
  }, [])

  const schedule = useCallback(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(hide, DURATION)
  }, [hide])

  const show = useCallback(
    (payload: Payload | null) => {
      if (!payload) return
      setToast(payload)
      setVisible(true)
      schedule()
    },
    [schedule],
  )

  useEffect(() => {
    invoke<Payload | null>('toast_current').then(show)
    const off = listen<Payload>('toast', (event) => show(event.payload))
    return () => {
      off.then((fn) => fn())
    }
  }, [show])

  if (!toast) return null
  const item = content[toast.kind] ?? content.copied
  const detail = toast.detail ?? ''
  const copiedAndSaved = toast.kind === 'copied' && !!toast.detail
  const body = t(copiedAndSaved ? 'toast.copiedSavedBody' : item.body)
    .replace('{n}', detail)
    .replace('{file}', detail.split(/[\\/]/).pop() ?? '')
  const clickable = (toast.kind !== 'copied' || copiedAndSaved) && toast.kind !== 'tray'

  const onClick = () => {
    if (toast.kind === 'saved' || toast.kind === 'gif' || copiedAndSaved)
      invoke('reveal_last_saved').catch(() => undefined)
    else if (toast.kind === 'update') emitTo('main', 'install-update')
    else if (clickable) ipc.openStash()
    hide()
  }

  return (
    <div className="flex size-full items-center justify-center p-4">
      <button
        type="button"
        onClick={onClick}
        onMouseEnter={() => window.clearTimeout(timer.current)}
        onMouseLeave={schedule}
        className="flex w-full items-center gap-3 rounded-panel border border-hud-line bg-hud px-4 py-3 text-left shadow-float transition-[opacity,transform] duration-150 ease-out [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:stroke-[1.75] [&>svg]:text-hud-strong"
        style={{
          opacity: visible ? 1 : 0,
          transform: visible ? 'translateY(0)' : 'translateY(-6px)',
          cursor: clickable ? 'pointer' : 'default',
        }}
      >
        {item.icon}
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium text-hud-strong">{t(item.title)}</span>
          <span className="block truncate text-[12px] text-hud-muted">{body}</span>
        </span>
        <img
          src="/captu-symbol.svg"
          alt=""
          className="size-5 shrink-0 opacity-90"
          draggable={false}
        />
      </button>
    </div>
  )
}
