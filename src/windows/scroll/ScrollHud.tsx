import { useEffect, useState } from 'react'
import { listen } from '@tauri-apps/api/event'
import { useT } from '@/lib/i18n'
import { ipc } from '@/lib/ipc'
import { Button } from '@/ui/atoms'

export const ScrollHud = () => {
  const t = useT()
  const [height, setHeight] = useState(0)

  useEffect(() => {
    const off = listen<number>('scroll-progress', (event) => setHeight(event.payload))
    return () => {
      off.then((fn) => fn())
    }
  }, [])

  return (
    <div className="flex size-full items-center justify-between gap-3 border border-hud-line bg-hud pr-1.5 pl-3.5 text-hud-strong">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="size-2 shrink-0 animate-pulse rounded-full bg-brand" aria-hidden />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[13px]">{t('scroll.capturing')}</div>
          <div className="font-mono text-[11px] text-hud-muted tabular-nums">
            {height ? `${height} px · ` : ''}
            {t('scroll.escHint')}
          </div>
        </div>
      </div>
      <Button size="sm" variant="hud-primary" onClick={() => ipc.stopScroll()}>
        {t('scroll.stop')}
      </Button>
    </div>
  )
}
