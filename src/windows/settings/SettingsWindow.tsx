import { useCallback, useEffect, useState } from 'react'
import {
  Archive,
  ArrowUpRight,
  FolderOpen,
  Info,
  Keyboard,
  NotebookPen,
  SlidersHorizontal,
} from 'lucide-react'
import { getVersion } from '@tauri-apps/api/app'
import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart'
import { open } from '@tauri-apps/plugin-dialog'
import { invoke } from '@tauri-apps/api/core'
import { openUrl } from '@tauri-apps/plugin-opener'
import { useT, type MessageKey } from '@/lib/i18n'
import { ipc } from '@/lib/ipc'
import type { Language, Settings } from '@/lib/settings'
import { Button, IconButton, Segmented, Select, Switch, Tooltip } from '@/ui/atoms'
import { ColorChoice, Logo, SettingRow, ShortcutField } from '@/ui/molecules'
import { SettingsNav, type NavItem } from '@/ui/organisms'
import { SettingsLayout } from '@/ui/templates/SettingsLayout'

type Section = 'general' | 'shortcuts' | 'stash' | 'about'

type SettingsWindowProps = {
  settings: Settings
  update: (patch: Partial<Settings>) => Promise<Settings>
}

const General = ({ settings, update }: SettingsWindowProps) => {
  const t = useT()
  const [folder, setFolder] = useState('')
  const [autostart, setAutostart] = useState(false)

  useEffect(() => {
    ipc.outputFolder().then(setFolder)
    isEnabled()
      .then(setAutostart)
      .catch(() => setAutostart(false))
  }, [settings.folder])

  const chooseFolder = async () => {
    const picked = await open({ directory: true, defaultPath: folder })
    if (typeof picked === 'string') await update({ folder: picked })
  }

  const toggleAutostart = async (on: boolean) => {
    setAutostart(on)
    try {
      await (on ? enable() : disable())
    } catch {
      setAutostart(!on)
    }
  }

  const languages: Array<{ value: Language; label: string }> = [
    { value: 'auto', label: t('settings.languageAuto') },
    { value: 'es', label: 'Español' },
    { value: 'en', label: 'English' },
  ]

  return (
    <div>
      <SettingRow label={t('settings.language')}>
        <Select
          label={t('settings.language')}
          value={settings.language}
          options={languages}
          onValueChange={async (language) => {
            await update({ language })
            await ipc.applySettings()
          }}
        />
      </SettingRow>
      <SettingRow label={t('settings.markColor')} hint={t('settings.markColorHint')}>
        <ColorChoice
          label={t('settings.markColor')}
          value={settings.markColor}
          onChange={(markColor) => update({ markColor })}
        />
      </SettingRow>
      <SettingRow label={t('settings.format')} hint={t('settings.formatHint')}>
        <Segmented
          label={t('settings.format')}
          value={settings.format}
          options={[
            { value: 'png', label: 'PNG' },
            { value: 'jpg', label: 'JPG' },
          ]}
          onValueChange={(format) => update({ format })}
        />
      </SettingRow>
      <SettingRow label={t('settings.folder')} hint={<span title={folder}>{folder}</span>}>
        <Tooltip content={t('settings.open')}>
          <IconButton
            label={t('settings.open')}
            onClick={() => invoke('open_output_folder').catch(() => undefined)}
          >
            <FolderOpen />
          </IconButton>
        </Tooltip>
        <Button onClick={chooseFolder}>{t('settings.change')}</Button>
      </SettingRow>
      <SettingRow label={t('settings.autostart')}>
        <Switch
          label={t('settings.autostart')}
          checked={autostart}
          onCheckedChange={toggleAutostart}
        />
      </SettingRow>
      <SettingRow label={t('settings.sound')}>
        <Switch
          label={t('settings.sound')}
          checked={settings.sound}
          onCheckedChange={(sound) => update({ sound })}
        />
      </SettingRow>
    </div>
  )
}

const shortcutRows: Array<{ key: keyof Settings; label: MessageKey; id: string }> = [
  { key: 'shortcutArea', label: 'settings.shortcutArea', id: 'area' },
  { key: 'shortcutScreen', label: 'settings.shortcutScreen', id: 'screen' },
  { key: 'shortcutText', label: 'settings.shortcutText', id: 'text' },
  { key: 'shortcutScroll', label: 'settings.shortcutScroll', id: 'scroll' },
  { key: 'shortcutNote', label: 'settings.shortcutNote', id: 'note' },
]

const Shortcuts = ({ settings, update }: SettingsWindowProps) => {
  const t = useT()
  const [failed, setFailed] = useState<string[]>([])

  useEffect(() => {
    ipc.applySettings().then(setFailed)
  }, [])

  const change = useCallback(
    async (key: keyof Settings, value: string) => {
      await update({ [key]: value })
      setFailed(await ipc.applySettings())
    },
    [update],
  )

  return (
    <div>
      <p className="mb-2 text-[13px] text-text-muted">{t('settings.shortcutHint')}</p>
      {shortcutRows.map((row) => (
        <SettingRow
          key={row.key}
          label={t(row.label)}
          error={failed.includes(row.id) ? t('settings.shortcutTaken') : undefined}
        >
          <ShortcutField
            label={t(row.label)}
            value={settings[row.key] as string}
            onChange={(value) => change(row.key, value)}
          />
        </SettingRow>
      ))}
    </div>
  )
}

const Stash = () => {
  const t = useT()
  return (
    <div className="flex max-w-[440px] flex-col items-start gap-4 pt-2">
      <p className="text-[14px] leading-relaxed text-text-soft">{t('settings.stashHint')}</p>
      <div className="flex gap-2">
        <Button icon={<Archive className="size-4" />} onClick={() => ipc.openStash()}>
          {t('settings.stashOpen')}
        </Button>
        <Button
          variant="ghost"
          icon={<NotebookPen className="size-4" />}
          onClick={() => ipc.openNote()}
        >
          {t('stash.newNote')}
        </Button>
      </div>
    </div>
  )
}

const About = () => {
  const t = useT()
  const [version, setVersion] = useState('')
  useEffect(() => {
    getVersion().then(setVersion)
  }, [])

  const link = (label: string, url: string) => (
    <button
      type="button"
      onClick={() => openUrl(url)}
      className="group flex items-center gap-1 text-[13px] text-text hover:text-brand"
    >
      {label}
      <ArrowUpRight className="size-3.5 text-text-muted group-hover:text-brand" />
    </button>
  )

  return (
    <div className="flex max-w-[440px] flex-col gap-5 pt-2">
      <div className="flex items-end gap-3">
        <Logo height={44} />
        <span className="pb-1 font-mono text-[12px] text-text-muted">
          {t('settings.version')} {version}
        </span>
      </div>
      <p className="text-[14px] leading-relaxed text-text-soft">{t('settings.aboutBody')}</p>
      <div className="flex flex-col gap-2 border-t border-line pt-4">
        {link(t('settings.source'), 'https://github.com/Tiny-Studio-AR/captu')}
        {link(t('settings.license'), 'https://github.com/Tiny-Studio-AR/captu/blob/main/LICENSE')}
        {link(`${t('credit.by')} Tiny Studio`, 'https://tinystudioar.com')}
      </div>
    </div>
  )
}

export const SettingsWindow = (props: SettingsWindowProps) => {
  const t = useT()
  const [section, setSection] = useState<Section>('general')

  const items: NavItem<Section>[] = [
    { id: 'general', label: t('settings.general'), icon: <SlidersHorizontal /> },
    { id: 'shortcuts', label: t('settings.shortcuts'), icon: <Keyboard /> },
    { id: 'stash', label: t('settings.stash'), icon: <Archive /> },
    { id: 'about', label: t('settings.about'), icon: <Info /> },
  ]

  const titles: Record<Section, MessageKey> = {
    general: 'settings.general',
    shortcuts: 'settings.shortcuts',
    stash: 'settings.stash',
    about: 'settings.about',
  }

  return (
    <SettingsLayout
      nav={<SettingsNav items={items} value={section} onChange={setSection} />}
      title={t(titles[section])}
    >
      {section === 'general' && <General {...props} />}
      {section === 'shortcuts' && <Shortcuts {...props} />}
      {section === 'stash' && <Stash />}
      {section === 'about' && <About />}
    </SettingsLayout>
  )
}
