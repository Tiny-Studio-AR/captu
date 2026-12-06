import { StrictMode, useEffect, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { I18nContext, resolveLanguage, translate } from '@/lib/i18n'
import { useSettings } from '@/lib/settings'
import { playShutter } from '@/lib/sound'
import { useTheme } from '@/lib/theme'
import { findUpdate, installUpdate } from '@/lib/update'
import { TooltipProvider } from '@/ui/atoms'
import { OverlayWindow } from '@/windows/overlay/OverlayWindow'
import { PinWindow } from '@/windows/pin/PinWindow'
import { NoteWindow } from '@/windows/note/NoteWindow'
import { StashWindow } from '@/windows/stash/StashWindow'
import { RecordHud } from '@/windows/record/RecordHud'
import { ScrollHud } from '@/windows/scroll/ScrollHud'
import { SettingsWindow } from '@/windows/settings/SettingsWindow'
import { ToastWindow } from '@/windows/toast/ToastWindow'
import { WelcomeWindow } from '@/windows/welcome/WelcomeWindow'
import './styles.css'

const view = new URLSearchParams(location.search).get('view') ?? 'settings'

const App = () => {
  const { settings, update, reload } = useSettings()
  useTheme(settings?.theme ?? 'auto', view === 'settings' || view === 'stash' || view === 'note')
  const t = useMemo(
    () => translate(resolveLanguage(settings?.language ?? 'auto')),
    [settings?.language],
  )

  useEffect(() => {
    if (view !== 'settings') return
    const off = listen('shutter', playShutter)
    return () => {
      off.then((fn) => fn())
    }
  }, [])

  useEffect(() => {
    if (view !== 'settings' || !settings) return
    requestAnimationFrame(() => invoke('main_ready'))
    findUpdate().then((update) => {
      if (update) invoke('show_toast', { kind: 'update', detail: update.version })
    })
    const off = listen('install-update', () => installUpdate().catch(() => undefined))
    return () => {
      off.then((fn) => fn())
    }
  }, [settings !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.documentElement.lang = resolveLanguage(settings?.language ?? 'auto')
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [settings?.language, reload])

  if (!settings) return null

  return (
    <I18nContext.Provider value={t}>
      <TooltipProvider>
        {view === 'overlay' && (
          <OverlayWindow
            markColor={settings.markColor}
            onMarkColor={(markColor) => update({ markColor })}
          />
        )}
        {view === 'pin' && <PinWindow />}
        {view === 'stash' && <StashWindow />}
        {view === 'note' && <NoteWindow />}
        {view === 'scroll' && <ScrollHud />}
        {view === 'record' && <RecordHud />}
        {view === 'toast' && <ToastWindow />}
        {view === 'settings' &&
          (settings.onboarded ? (
            <SettingsWindow settings={settings} update={update} />
          ) : (
            <WelcomeWindow settings={settings} update={update} />
          ))}
      </TooltipProvider>
    </I18nContext.Provider>
  )
}

const backgrounds: Record<string, string> = {
  overlay: 'transparent',
  toast: 'transparent',
  pin: '#000',
  scroll: '#1c1c22',
}

if (view in backgrounds) {
  document.documentElement.style.background = 'transparent'
  document.body.style.background = backgrounds[view]
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
