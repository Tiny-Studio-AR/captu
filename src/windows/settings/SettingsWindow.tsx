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
import { cn } from '@/lib/cn'
import { ipc } from '@/lib/ipc'
import { findUpdate, installUpdate } from '@/lib/update'
import { defaultSettings, type Language, type Settings } from '@/lib/settings'
import { Button, IconButton, Kbd, Segmented, Select, Switch, Tooltip } from '@/ui/atoms'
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
  const [printTaken, setPrintTaken] = useState(false)
  const usesPrint = settings.shortcutArea === 'PrintScreen'

  useEffect(() => {
    ipc.applySettings().then((list) => {
      setFailed(list)
      setPrintTaken(settings.shortcutArea === 'PrintScreen' && list.includes('area'))
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const change = useCallback(
    async (key: keyof Settings, value: string) => {
      await update({ [key]: value })
      setFailed(await ipc.applySettings())
    },
    [update],
  )

  const togglePrint = async (enable: boolean) => {
    const result = await invoke<{ enabled: boolean; taken: boolean }>('set_printscreen', { enable })
    await update({})
    setPrintTaken(result.taken)
    setFailed(await ipc.applySettings())
  }

  const restore = async () => {
    if (usesPrint) await invoke('set_printscreen', { enable: false })
    await update({
      shortcutArea: defaultSettings.shortcutArea,
      shortcutScreen: defaultSettings.shortcutScreen,
      shortcutText: defaultSettings.shortcutText,
      shortcutScroll: defaultSettings.shortcutScroll,
      shortcutNote: defaultSettings.shortcutNote,
    })
    setPrintTaken(false)
    setFailed(await ipc.applySettings())
  }

  return (
    <div className="flex flex-col">
      <div className="mb-3 rounded-panel border border-line p-4">
        <div className="flex items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-[14px] text-text">
              {t('settings.printTitle')} <Kbd>Impr Pant</Kbd>
            </div>
            <div className="mt-1 text-[12px] text-text-muted">{t('settings.printHint')}</div>
          </div>
          <Switch
            label={t('settings.printTitle')}
            checked={usesPrint}
            onCheckedChange={togglePrint}
          />
        </div>
        {printTaken && (
          <div className="mt-3 flex items-start justify-between gap-4 border-t border-line pt-3">
            <p className="text-[12px] leading-relaxed text-danger">{t('settings.printTaken')}</p>
            <Button size="sm" onClick={() => invoke('open_installed_apps')}>
              {t('settings.printApps')}
            </Button>
          </div>
        )}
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
      <UpdateRow />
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
