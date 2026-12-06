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
import { getAutostart, isStoreBuild, saveAutostart } from '@/lib/distribution'
import { open } from '@tauri-apps/plugin-dialog'
import { invoke } from '@tauri-apps/api/core'
import { openUrl } from '@tauri-apps/plugin-opener'
import { useT, type MessageKey } from '@/lib/i18n'
import { cn } from '@/lib/cn'
import { assetUrl, ipc, type StashEntry } from '@/lib/ipc'
import { shortcutParts } from '@/lib/shortcut'
import { listen } from '@tauri-apps/api/event'
import { findUpdate, installUpdate } from '@/lib/update'
import { defaultSettings, type Language, type Settings } from '@/lib/settings'
import { Button, IconButton, Kbd, Segmented, Select, Switch, Tooltip } from '@/ui/atoms'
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
    getAutostart()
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
      setAutostart(await saveAutostart(on))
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
    key: 'shortcutRecord',
    label: 'settings.shortcutRecord',
    hint: 'settings.shortcutRecordHint',
    id: 'record',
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
      shortcutRecord: defaultSettings.shortcutRecord,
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

const Stash = ({ settings }: { settings: Settings }) => {
  const t = useT()
  const [entries, setEntries] = useState<StashEntry[]>([])
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const refresh = () => ipc.stashList().then(setEntries)
    refresh()
    const off = listen('stash-changed', refresh)
    return () => {
      off.then((fn) => fn())
    }
  }, [])

  const captures = entries.filter((entry) => entry.width !== null).length
  const notes = entries.length - captures
  const recent = entries.slice(0, 4)
  const noteKeys = shortcutParts(settings.shortcutNote)

  const saveAll = async () => {
    await ipc.stashSaveAll()
    setSaved(true)
    window.setTimeout(() => setSaved(false), 1600)
  }

  return (
    <div className="flex flex-col">
      <p className="mb-4 text-[14px] leading-relaxed text-text-soft">{t('settings.stashHint')}</p>

      <div className="rounded-panel border border-line p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-[14px] text-text">{t('settings.stashInside')}</div>
            <div className="mt-0.5 text-[12px] text-text-muted tabular-nums">
              {t('settings.stashCount')
                .replace('{c}', String(captures))
                .replace('{n}', String(notes))}
            </div>
          </div>
          <Button icon={<Archive className="size-4" />} onClick={() => ipc.openStash()}>
            {t('settings.stashOpen')}
          </Button>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2">
          {Array.from({ length: 4 }, (_, i) => {
            const entry = recent[i]
            if (!entry) {
              return (
                <div
                  key={`empty-${i}`}
                  className="aspect-[4/3] rounded-control border border-dashed border-line"
                />
              )
            }
            return entry.width !== null ? (
              <img
                key={entry.id}
                src={assetUrl(`stash/${entry.id}`)}
                alt=""
                draggable={false}
                className="aspect-[4/3] w-full rounded-control border border-line bg-subtle object-cover"
              />
            ) : (
              <div
                key={entry.id}
                className="aspect-[4/3] overflow-hidden rounded-control border border-line bg-subtle p-2 text-[11px] leading-snug text-text-soft"
              >
                {entry.note}
              </div>
            )
          })}
        </div>
        {entries.length === 0 && (
          <p className="mt-3 text-[12px] text-text-muted">{t('settings.stashEmpty')}</p>
        )}
      </div>

      <div className="mt-2">
        <SettingRow label={t('stash.newNote')} hint={t('settings.shortcutNoteHint')}>
          {noteKeys.length > 0 && (
            <span className="flex gap-1">
              {noteKeys.map((part) => (
                <Kbd key={part}>{part}</Kbd>
              ))}
            </span>
          )}
          <Button icon={<NotebookPen className="size-4" />} onClick={() => ipc.openNote()}>
            {t('settings.stashWrite')}
          </Button>
        </SettingRow>
        <SettingRow label={t('stash.saveAll')} hint={t('settings.stashSaveAllHint')}>
          <Button
            icon={saved ? <CheckCircle2 className="size-4" /> : <Download className="size-4" />}
            onClick={saveAll}
            disabled={captures === 0}
          >
            {saved ? t('stash.savedAll') : t('stash.saveAll')}
          </Button>
        </SettingRow>
        <SettingRow label={t('settings.stashClear')} hint={t('settings.stashClearHint')}>
          <Button
            variant="ghost"
            className="text-danger hover:text-danger"
            onClick={() => ipc.stashClear()}
            disabled={entries.length === 0}
          >
            {t('stash.clear')}
          </Button>
        </SettingRow>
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
  const [store, setStore] = useState(false)

  useEffect(() => {
    isStoreBuild().then(setStore)
  }, [])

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

  if (store) {
    return (
      <div className="flex items-center gap-3 rounded-panel border border-line px-4 py-3">
        <CheckCircle2 className="size-4 shrink-0 text-[#34C759]" />
        <span className="text-[13px] text-text-muted">{t('update.store')}</span>
      </div>
    )
  }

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
      {section === 'stash' && <Stash settings={props.settings} />}
      {section === 'about' && <About />}
    </SettingsLayout>
  )
}
