import { useCallback, useEffect, useState } from 'react'
import { LazyStore } from '@tauri-apps/plugin-store'
import type { Theme } from '@/lib/theme'

export type Language = 'auto' | 'es' | 'en'
export type ImageFormat = 'png' | 'jpg'

export type Settings = {
  language: Language
  format: ImageFormat
  folder: string | null
  sound: boolean
  autoSave: boolean
  theme: Theme
  shortcutArea: string
  shortcutScreen: string
  shortcutText: string
  shortcutScroll: string
  shortcutRecord: string
  shortcutNote: string
  onboarded: boolean
  markColor: string
  version: number
}

export const defaultSettings: Settings = {
  language: 'auto',
  format: 'png',
  folder: null,
  sound: false,
  autoSave: false,
  theme: 'auto',
  shortcutArea: 'CommandOrControl+Alt+A',
  shortcutScreen: 'CommandOrControl+Alt+P',
  shortcutText: 'CommandOrControl+Alt+T',
  shortcutScroll: 'CommandOrControl+Alt+D',
  shortcutRecord: 'CommandOrControl+Alt+G',
  shortcutNote: 'CommandOrControl+Alt+N',
  onboarded: false,
  markColor: '#FF3B30',
  version: 2,
}

const store = new LazyStore('settings.json')

export const loadSettings = async (): Promise<Settings> => {
  const saved = await store.get<Partial<Settings>>('settings')
  const settings = { ...defaultSettings, ...saved, version: defaultSettings.version }
  if (saved && saved.version === undefined && !saved.shortcutScroll) {
    settings.shortcutScroll = defaultSettings.shortcutScroll
  }
  return settings
}

export const saveSettings = async (settings: Settings) => {
  await store.set('settings', settings)
  await store.save()
}

export const useSettings = () => {
  const [settings, setSettings] = useState<Settings | null>(null)

  useEffect(() => {
    loadSettings().then(setSettings)
  }, [])

  const update = useCallback(async (patch: Partial<Settings>) => {
    const next = { ...(await loadSettings()), ...patch }
    setSettings(next)
    await saveSettings(next)
    return next
  }, [])

  const reload = useCallback(() => loadSettings().then(setSettings), [])

  return { settings, update, reload }
}
