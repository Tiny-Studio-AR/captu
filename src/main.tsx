import { StrictMode, useEffect, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { listen } from '@tauri-apps/api/event'
import { I18nContext, resolveLanguage, translate } from '@/lib/i18n'
import { useSettings } from '@/lib/settings'
import { playShutter } from '@/lib/sound'
import { TooltipProvider } from '@/ui/atoms'
import { OverlayWindow } from '@/windows/overlay/OverlayWindow'
import { PinWindow } from '@/windows/pin/PinWindow'
import { NoteWindow } from '@/windows/note/NoteWindow'
import { StashWindow } from '@/windows/stash/StashWindow'
import { ScrollHud } from '@/windows/scroll/ScrollHud'
import { SettingsWindow } from '@/windows/settings/SettingsWindow'
import './styles.css'

const view = new URLSearchParams(location.search).get('view') ?? 'settings'

const App = () => {
  const { settings, update, reload } = useSettings()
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
    document.documentElement.lang = resolveLanguage(settings?.language ?? 'auto')
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [settings?.language, reload])

  if (!settings) return null

  return (
    <I18nContext.Provider value={t}>
      <TooltipProvider>
        {view === 'overlay' && <OverlayWindow />}
        {view === 'pin' && <PinWindow />}
        {view === 'stash' && <StashWindow />}
        {view === 'note' && <NoteWindow />}
        {view === 'scroll' && <ScrollHud />}
        {view === 'settings' && <SettingsWindow settings={settings} update={update} />}
      </TooltipProvider>
    </I18nContext.Provider>
  )
}

if (view === 'overlay' || view === 'pin' || view === 'scroll') {
  document.documentElement.style.background = 'transparent'
  document.body.style.background = view === 'scroll' ? '#1c1c22' : '#000'
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
