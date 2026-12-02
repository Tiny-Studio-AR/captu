import { useCallback, useEffect, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import { useT } from '@/lib/i18n'
import { Button, Kbd, Switch } from '@/ui/atoms'

type PrintScreenCardProps = {
  enabled: boolean
  onChanged: () => Promise<unknown> | void
}

type Result = { enabled: boolean; taken: boolean; apps: string[]; windows: boolean }

export const PrintScreenCard = ({ enabled, onChanged }: PrintScreenCardProps) => {
  const t = useT()
  const [apps, setApps] = useState<string[]>([])
  const [taken, setTaken] = useState(false)
  const [windows, setWindows] = useState(false)

  const check = useCallback(async () => {
    if (!enabled) {
      setApps([])
      setWindows(false)
      return
    }
    const result = await invoke<Result>('printscreen_status')
    setApps(result.apps)
    setWindows(result.windows)
  }, [enabled])

  useEffect(() => {
    check()
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [check])

  const toggle = async (enable: boolean) => {
    const result = await invoke<Result>('set_printscreen', { enable })
    setApps(result.apps)
    setTaken(result.taken)
    setWindows(result.windows)
    await onChanged()
  }

  const conflict = enabled && !windows && (taken || apps.length > 0)
  const names = apps.join(', ')

  return (
    <div className="rounded-panel border border-line p-4">
      <div className="flex items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-[14px] text-text">
            {t('settings.printTitle')} <Kbd>Impr Pant</Kbd>
          </div>
          <div className="mt-1 text-[12px] text-text-muted">{t('settings.printHint')}</div>
        </div>
        <Switch label={t('settings.printTitle')} checked={enabled} onCheckedChange={toggle} />
      </div>
      {enabled && windows && (
        <div className="mt-3 flex items-start gap-3 border-t border-line pt-3">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" />
          <div className="flex-1">
            <p className="text-[12px] leading-relaxed text-text">{t('settings.printWindows')}</p>
            <Button size="sm" className="mt-2" onClick={() => invoke('open_printscreen_settings')}>
              {t('settings.printOpenWindows')}
            </Button>
          </div>
        </div>
      )}
      {conflict && (
        <div className="mt-3 flex items-start gap-3 border-t border-line pt-3">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" />
          <div className="flex-1">
            <p className="text-[12px] leading-relaxed text-text">
              {names
                ? t('settings.printConflict').replace('{apps}', names)
                : t('settings.printTaken')}
            </p>
            <Button size="sm" className="mt-2" onClick={() => invoke('open_installed_apps')}>
              {t('settings.printApps')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
