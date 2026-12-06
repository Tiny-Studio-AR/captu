import { useEffect, useState } from 'react'
import { listen } from '@tauri-apps/api/event'
import { useT } from '@/lib/i18n'
import { ipc } from '@/lib/ipc'
import { Button } from '@/ui/atoms'

const MAX_SECONDS = 30

const clock = (seconds: number) => `0:${String(seconds).padStart(2, '0')}`

export const RecordHud = () => {
  const t = useT()
  const [seconds, setSeconds] = useState(0)
  const [encoding, setEncoding] = useState(false)

  useEffect(() => {
    const offProgress = listen<number>('record-progress', (event) => setSeconds(event.payload))
    const offEncoding = listen('record-encoding', () => setEncoding(true))
    return () => {
      offProgress.then((fn) => fn())
      offEncoding.then((fn) => fn())
    }
  }, [])

  return (
    <div className="flex size-full items-center justify-between gap-3 border border-hud-line bg-hud pr-1.5 pl-3.5 text-hud-strong">
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={
            encoding
              ? 'size-2 shrink-0 rounded-full bg-hud-muted'
              : 'size-2 shrink-0 animate-pulse rounded-full bg-brand'
          }
          aria-hidden
        />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[13px]">
            {encoding ? t('record.encoding') : t('record.recording')}
          </div>
          <div className="font-mono text-[11px] text-hud-muted tabular-nums">
            {encoding
              ? t('record.encodingHint')
              : `${clock(seconds)} / ${clock(MAX_SECONDS)} · ${t('scroll.escHint')}`}
          </div>
        </div>
      </div>
      {!encoding && (
        <Button size="sm" variant="hud-primary" onClick={() => ipc.stopRecord()}>
          {t('scroll.stop')}
        </Button>
      )}
    </div>
  )
}
