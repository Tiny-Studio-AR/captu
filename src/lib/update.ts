import { check, type Update } from '@tauri-apps/plugin-updater'
import { relaunch } from '@tauri-apps/plugin-process'

let pending: Update | null = null

export const findUpdate = async () => {
  try {
    pending = await check()
  } catch {
    pending = null
  }
  return pending
}

export const installUpdate = async (onProgress?: (percent: number) => void) => {
  const update = pending ?? (await findUpdate())
  if (!update) return false
  let total = 0
  let done = 0
  await update.downloadAndInstall((event) => {
    if (event.event === 'Started') total = event.data.contentLength ?? 0
    if (event.event === 'Progress') {
      done += event.data.chunkLength
      if (total) onProgress?.(Math.round((done / total) * 100))
    }
  })
  await relaunch()
  return true
}
