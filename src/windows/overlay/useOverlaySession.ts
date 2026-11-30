import { useEffect, useRef, useState } from 'react'
import { listen } from '@tauri-apps/api/event'
import { assetUrl, ipc, type OverlaySession } from '@/lib/ipc'

export type LoadedSession = OverlaySession & {
  image: HTMLImageElement
  source: HTMLCanvasElement
  sourceCtx: CanvasRenderingContext2D
  shown: boolean
}

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('No se pudo cargar la captura'))
    image.src = url
  })

const nextPaint = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  )

export const useOverlaySession = () => {
  const [session, setSession] = useState<LoadedSession | null>(null)
  const current = useRef(0)

  useEffect(() => {
    const load = async () => {
      const info = await ipc.overlaySession()
      if (!info || info.session === current.current) return
      current.current = info.session
      setSession(null)
      try {
        const image = await loadImage(assetUrl(`frame/${info.monitor}`))
        if (current.current !== info.session) return
        const source = document.createElement('canvas')
        source.width = image.naturalWidth
        source.height = image.naturalHeight
        const sourceCtx = source.getContext('2d', { willReadFrequently: true })!
        sourceCtx.drawImage(image, 0, 0)
        setSession({ ...info, image, source, sourceCtx, shown: false })
        await nextPaint()
        await ipc.overlayReady()
        await nextPaint()
        if (current.current === info.session) {
          setSession((loaded) => loaded && { ...loaded, shown: true })
        }
      } catch {
        await ipc.cancelCapture()
      }
    }

    load()
    const unlistenStart = listen('capture-start', load)
    const unlistenEnd = listen('capture-end', () => {
      current.current = 0
      setSession(null)
    })
    return () => {
      unlistenStart.then((off) => off())
      unlistenEnd.then((off) => off())
    }
  }, [])

  return session
}
