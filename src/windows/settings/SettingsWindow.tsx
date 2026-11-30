import { useCallback, useEffect, useState } from 'react'
import {
  Archive,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FolderOpen,
  RefreshCw,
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
import { cn } from '@/lib/cn'
import { ipc } from '@/lib/ipc'
import { findUpdate, installUpdate } from '@/lib/update'
import { defaultSettings, type Language, type Settings } from '@/lib/settings'
import { Button, IconButton, Segmented, Select, Switch, Tooltip } from '@/ui/atoms'
import { ColorChoice, Logo, SettingRow, ShortcutField } from '@/ui/molecules'
import { PrintScreenCard, SettingsNav, type NavItem } from '@/ui/organisms'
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
      <SettingRow label={t('settings.theme')}>
        <Segmented
          label={t('settings.theme')}
          value={settings.theme}
          options={[
            { value: 'auto', label: t('settings.themeAuto') },
            { value: 'light', label: t('settings.themeLight') },
            { value: 'dark', label: t('settings.themeDark') },
          ]}
          onValueChange={(theme) => update({ theme })}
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
      <SettingRow label={t('settings.autoSave')} hint={t('settings.autoSaveHint')}>
        <Switch
          label={t('settings.autoSave')}
          checked={settings.autoSave}
          onCheckedChange={(autoSave) => update({ autoSave })}
        />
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

const shortcutRows: Array<{
  key: keyof Settings
  label: MessageKey
  hint: MessageKey
  id: string
}> = [
  {
    key: 'shortcutArea',
    label: 'settings.shortcutArea',
    hint: 'settings.shortcutAreaHint',
    id: 'area',
  },
  {
    key: 'shortcutScreen',
    label: 'settings.shortcutScreen',
    hint: 'settings.shortcutScreenHint',
    id: 'screen',
  },
  {
    key: 'shortcutText',
    label: 'settings.shortcutText',
    hint: 'settings.shortcutTextHint',
    id: 'text',
  },
  {
    key: 'shortcutScroll',
    label: 'settings.shortcutScroll',
    hint: 'settings.shortcutScrollHint',
    id: 'scroll',
  },
  {
    key: 'shortcutNote',
    label: 'settings.shortcutNote',
    hint: 'settings.shortcutNoteHint',
    id: 'note',
  },
]

const Shortcuts = ({ settings, update }: SettingsWindowProps) => {
  const t = useT()
  const [failed, setFailed] = useState<string[]>([])
  const usesPrint = settings.shortcutArea === 'PrintScreen'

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

  const restore = async () => {
    if (usesPrint) await invoke('set_printscreen', { enable: false })
    await update({
      shortcutArea: defaultSettings.shortcutArea,
      shortcutScreen: defaultSettings.shortcutScreen,
      shortcutText: defaultSettings.shortcutText,
      shortcutScroll: defaultSettings.shortcutScroll,
      shortcutNote: defaultSettings.shortcutNote,
    })
    setFailed(await ipc.applySettings())
  }

  return (
    <div className="flex flex-col">
      <div className="mb-3">
        <PrintScreenCard
          enabled={usesPrint}
          onChanged={async () => {
            await update({})
            setFailed(await ipc.applySettings())
          }}
        />
      </div>

      {shortcutRows.map((row) => (
        <SettingRow
          key={row.key}
          label={t(row.label)}
          hint={t(row.hint)}
          error={
            failed.includes(row.id) && !(row.id === 'area' && usesPrint)
              ? t('settings.shortcutTaken')
              : undefined
          }
        >
          <ShortcutField
            label={t(row.label)}
            value={settings[row.key] as string}
            onChange={(value) => change(row.key, value)}
          />
        </SettingRow>
      ))}

      <div className="mt-3 flex justify-end">
        <Button variant="ghost" size="sm" onClick={restore}>
          {t('settings.shortcutRestore')}
        </Button>
      </div>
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

type UpdateState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'latest' }
  | { kind: 'available'; version: string }
  | { kind: 'installing'; percent: number }
  | { kind: 'error' }

const UpdateRow = () => {
  const t = useT()
  const [state, setState] = useState<UpdateState>({ kind: 'idle' })

  const search = async () => {
    setState({ kind: 'checking' })
    const update = await findUpdate()
    setState(update ? { kind: 'available', version: update.version } : { kind: 'latest' })
  }

  const install = async () => {
    setState({ kind: 'installing', percent: 0 })
    try {
      await installUpdate((percent) => setState({ kind: 'installing', percent }))
    } catch {
      setState({ kind: 'error' })
    }
  }

  const message =
    state.kind === 'checking'
      ? t('update.checking')
      : state.kind === 'latest'
        ? t('update.latest')
        : state.kind === 'available'
          ? t('update.available').replace('{v}', state.version)
          : state.kind === 'installing'
            ? t('update.installing').replace('{n}', String(state.percent))
            : state.kind === 'error'
              ? t('update.error')
              : t('update.hint')

  return (
    <div className="flex items-center justify-between gap-4 rounded-panel border border-line px-4 py-3">
      <span className="flex items-center gap-3">
        {state.kind === 'latest' ? (
          <CheckCircle2 className="size-4 shrink-0 text-[#34C759]" />
        ) : state.kind === 'available' ? (
          <Download className="size-4 shrink-0 text-text" />
        ) : (
          <RefreshCw
            className={cn(
              'size-4 shrink-0 text-text-muted',
              (state.kind === 'checking' || state.kind === 'installing') && 'animate-spin',
            )}
          />
        )}
        <span
          className={cn(
            'text-[13px]',
            state.kind === 'error'
              ? 'text-danger'
              : state.kind === 'available'
                ? 'text-text'
                : 'text-text-muted',
          )}
        >
          {message}
        </span>
      </span>
      {state.kind === 'available' ? (
        <Button variant="primary" size="sm" onClick={install}>
          {t('update.install')}
        </Button>
      ) : (
        <Button
          size="sm"
          onClick={search}
          disabled={state.kind === 'checking' || state.kind === 'installing'}
        >
          {t('update.search')}
        </Button>
      )}
    </div>
  )
}

const About = () => {
  const t = useT()
  const [version, setVersion] = useState('')
  useEffect(() => {
    getVersion().then(setVersion)
  }, [])

  const links: Array<{ label: string; hint: string; url: string }> = [
    {
      label: t('settings.source'),
      hint: t('settings.sourceHint'),
      url: 'https://github.com/Tiny-Studio-AR/captu',
    },
    {
      label: t('settings.license'),
      hint: t('settings.licenseHint'),
      url: 'https://github.com/Tiny-Studio-AR/captu/blob/main/LICENSE',
    },
    {
      label: 'Tiny Studio',
      hint: t('settings.studioHint'),
      url: 'https://tinystudioar.com',
    },
  ]

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between gap-6 border-b border-line pt-1 pb-5">
        <Logo height={40} />
        <span className="rounded-control bg-subtle px-2.5 py-1 font-mono text-[12px] text-text-soft">
          {t('settings.version')} {version}
        </span>
      </div>
      <p className="py-5 text-[14px] leading-relaxed text-text-soft">{t('settings.aboutBody')}</p>
      <UpdateRow />
      <ul className="mt-4">
        {links.map((item) => (
          <li key={item.url} className="border-b border-line last:border-b-0">
            <button
              type="button"
              onClick={() => openUrl(item.url)}
              className="group flex w-full items-center justify-between gap-6 py-3 text-left"
            >
              <span className="min-w-0">
                <span className="block text-[14px] text-text">{item.label}</span>
                <span className="mt-0.5 block text-[12px] text-text-muted">{item.hint}</span>
              </span>
              <ArrowUpRight className="size-4 shrink-0 text-text-muted transition-transform duration-150 group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-text" />
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-auto pt-6 text-[12px] text-text-muted">{t('settings.madeIn')}</p>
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
