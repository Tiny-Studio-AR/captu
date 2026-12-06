import { convertFileSrc, invoke } from '@tauri-apps/api/core'

export type CaptureMode = 'area' | 'text' | 'scroll' | 'record'

export type WindowRect = { x: number; y: number; width: number; height: number; title: string }

export type OverlaySession = {
  session: number
  mode: CaptureMode
  monitor: number
  width: number
  height: number
  scale: number
  windows: WindowRect[]
}

export type FinishAction = 'copy' | 'save' | 'pin' | 'stash' | 'ocr'

export type FinishResult = { text: string | null; path: string | null }

export type StashEntry = {
  id: number
  created: number
  width: number | null
  height: number | null
  note: string
}

export type StashAction = 'copy' | 'copy-note' | 'save' | 'pin' | 'remove'

const assetBase = convertFileSrc('', 'captu').replace(/\/?$/, '/')

export const assetUrl = (path: string) => `${assetBase}${path}?t=${Date.now()}`

export const ipc = {
  overlaySession: () => invoke<OverlaySession | null>('overlay_session'),
  overlayReady: () => invoke<void>('overlay_ready'),
  startCapture: (mode: CaptureMode) => invoke<void>('start_capture', { mode }),
  cancelCapture: () => invoke<void>('cancel_capture'),
  finishCapture: (
    pixels: Uint8Array,
    meta: {
      action: FinishAction
      width: number
      height: number
      monitor: number
      left: number
      top: number
    },
  ) =>
    invoke<FinishResult>('finish_capture', pixels, {
      headers: {
        'x-action': meta.action,
        'x-width': String(meta.width),
        'x-height': String(meta.height),
        'x-monitor': String(meta.monitor),
        'x-left': String(meta.left),
        'x-top': String(meta.top),
      },
    }),
  stashList: () => invoke<StashEntry[]>('stash_list'),
  stashAction: (id: number, action: StashAction) =>
    invoke<string | null>('stash_action', { id, action }),
  stashSetNote: (id: number, note: string) => invoke<void>('stash_set_note', { id, note }),
  stashAddNote: (note: string) => invoke<void>('stash_add_note', { note }),
  stashSaveAll: () => invoke<number>('stash_save_all'),
  stashClear: () => invoke<void>('stash_clear'),
  openStash: () => invoke<void>('open_stash'),
  openNote: () => invoke<void>('open_note'),
  closeNote: () => invoke<void>('close_note'),
  pinClose: () => invoke<void>('pin_close'),
  outputFolder: () => invoke<string>('output_folder'),
  applySettings: () => invoke<string[]>('apply_settings'),
  startScroll: (monitor: number, left: number, top: number, width: number, height: number) =>
    invoke<void>('start_scroll', { monitor, left, top, width, height }),
  stopScroll: () => invoke<void>('stop_scroll'),
  startRecord: (monitor: number, left: number, top: number, width: number, height: number) =>
    invoke<void>('start_record', { monitor, left, top, width, height }),
  stopRecord: () => invoke<void>('stop_record'),
}
