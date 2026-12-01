import { invoke } from '@tauri-apps/api/core'

let store: Promise<boolean> | null = null

export const isStoreBuild = () =>
  (store ??= invoke<string>('distribution')
    .then((kind) => kind === 'store')
    .catch(() => false))

export const getAutostart = () => invoke<boolean>('autostart_enabled')

export const saveAutostart = (enable: boolean) => invoke<boolean>('set_autostart', { enable })
