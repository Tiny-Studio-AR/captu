import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, Loader2, ScanText } from 'lucide-react'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { useT } from '@/lib/i18n'
import { recentColors, rememberColor } from '@/lib/recentColors'
import { ipc, type FinishAction } from '@/lib/ipc'
import { Loupe, Toast } from '@/ui/molecules'
import { SelectionFrame, Toolbar, type Handle } from '@/ui/organisms'
import { strokeSizes, type StrokeSize } from '@/ui/tokens'
import {
  clampRect,
  drawShape,
  hitTest,
  normalize,
  canFill,
  shapeBounds,
  textBox,
  textFont,
  translateShape,
  type Fill,
  type Point,
  type Rect,
  type Shape,
  type Tool,
} from './shapes'
import { useOverlaySession, type LoadedSession } from './useOverlaySession'

type Phase = 'idle' | 'dragging' | 'editing' | 'busy'

type Gesture =
  | { kind: 'move'; start: Point; origin: Rect }
  | { kind: 'resize'; handle: Handle; origin: Rect }
  | {
      kind: 'shape'
      start: Point
      index: number
      origin: Shape
      moved: boolean
      editOnClick: boolean
    }
  | { kind: 'text'; start: Point; origin: Point }
  | { kind: 'handle'; index: number; grip: Grip; origin: Shape; moved: boolean }
  | { kind: 'draw' }
  | null

type Grip = 'from' | 'to' | 'nw' | 'ne' | 'sw' | 'se'

const gripsFor = (shape: Shape): Array<{ grip: Grip; at: Point }> => {
  if (shape.kind === 'line' || shape.kind === 'arrow') {
    return [
      { grip: 'from', at: shape.from },
      { grip: 'to', at: shape.to },
    ]
  }
  if (shape.kind === 'rect' || shape.kind === 'ellipse' || shape.kind === 'blur') {
    const r = normalize(shape.from, shape.to)
    return [
      { grip: 'nw', at: { x: r.x, y: r.y } },
      { grip: 'ne', at: { x: r.x + r.width, y: r.y } },
      { grip: 'sw', at: { x: r.x, y: r.y + r.height } },
      { grip: 'se', at: { x: r.x + r.width, y: r.y + r.height } },
    ]
  }
  return []
}

const dragGrip = (shape: Shape, grip: Grip, p: Point): Shape => {
  if (!('from' in shape)) return shape
  if (grip === 'from') return { ...shape, from: p }
  if (grip === 'to') return { ...shape, to: p }
  const r = normalize(shape.from, shape.to)
  const left = grip.includes('w') ? p.x : r.x
  const right = grip.includes('e') ? p.x : r.x + r.width
  const top = grip.includes('n') ? p.y : r.y
  const bottom = grip.includes('s') ? p.y : r.y + r.height
  return { ...shape, from: { x: left, y: top }, to: { x: right, y: bottom } }
}

type TextDraft = { at: Point; value: string; size: number; color: string }

const textSizes: Record<StrokeSize, number> = { s: 18, m: 24, l: 34 }
const toolKeys: Record<string, Tool> = {
  r: 'rect',
  e: 'ellipse',
  l: 'line',
  a: 'arrow',
  p: 'pen',
  b: 'blur',
  t: 'text',
  n: 'step',
}
const MIN_SELECTION = 4

const toHex = (data: Uint8ClampedArray) =>
  `#${[data[0], data[1], data[2]]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`

const snap = (from: Point, to: Point, kind: Tool): Point => {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (kind === 'rect' || kind === 'ellipse' || kind === 'blur') {
    const size = Math.max(Math.abs(dx), Math.abs(dy))
    return { x: from.x + Math.sign(dx || 1) * size, y: from.y + Math.sign(dy || 1) * size }
  }
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
  const length = Math.hypot(dx, dy)
  return { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length }
}

const resizeRect = (origin: Rect, handle: Handle, p: Point): Rect => {
  let { x, y } = origin
  let right = origin.x + origin.width
  let bottom = origin.y + origin.height
  if (handle.includes('w')) x = p.x
  if (handle.includes('e')) right = p.x
  if (handle.includes('n')) y = p.y
  if (handle.includes('s')) bottom = p.y
  return normalize({ x, y }, { x: right, y: bottom })
}

const Editor = ({
  session,
  markColor,
  onMarkColor,
}: { session: LoadedSession } & OverlayWindowProps) => {
  const t = useT()
  const ratio = session.width / window.innerWidth
  const viewW = window.innerWidth
  const viewH = window.innerHeight

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)

  const [phase, setPhase] = useState<Phase>('idle')
  const [pointer, setPointer] = useState<Point>({ x: -100, y: -100 })
  const [anchor, setAnchor] = useState<Point>({ x: 0, y: 0 })
  const [selection, setSelection] = useState<Rect | null>(null)
  const [gesture, setGesture] = useState<Gesture>(null)
  const [tool, setTool] = useState<Tool | null>(null)
  const [color, setColor] = useState(markColor)
  const [stroke, setStroke] = useState<StrokeSize>('m')
  const [fill, setFill] = useState<Fill>('none')
  const [recent, setRecent] = useState(recentColors)
  const [shapes, setShapes] = useState<Shape[]>([])
  const [history, setHistory] = useState<Shape[][]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [draft, setDraft] = useState<Shape | null>(null)
  const [text, setText] = useState<TextDraft | null>(null)
  const [toast, setToast] = useState<{ icon: React.ReactNode; message: string } | null>(null)
  const [toolbarSize, setToolbarSize] = useState({ width: 0, height: 44 })
  const [uses] = useState(() => Number(localStorage.getItem('captu.uses') ?? 0))
  const [picking, setPicking] = useState(false)

  const toPhysical = useCallback((p: Point): Point => ({ x: p.x * ratio, y: p.y * ratio }), [ratio])
  const physicalStroke = strokeSizes[stroke] * ratio

  const shapesRef = useRef(shapes)
  shapesRef.current = shapes
  const historyRef = useRef(history)
  historyRef.current = history

  const commit = useCallback((next: Shape[]) => {
    setHistory([...historyRef.current, shapesRef.current])
    setShapes(next)
  }, [])

  const undo = useCallback(() => {
    const h = historyRef.current
    if (!h.length) return
    setShapes(h[h.length - 1])
    setHistory(h.slice(0, -1))
    setSelected(null)
  }, [])

  const hovered = useMemo(() => {
    if (phase !== 'idle') return null
    const p = toPhysical(pointer)
    const win = session.windows.find(
      (w) => p.x >= w.x && p.x <= w.x + w.width && p.y >= w.y && p.y <= w.y + w.height,
    )
    return win
      ? {
          x: win.x / ratio,
          y: win.y / ratio,
          width: win.width / ratio,
          height: win.height / ratio,
          title: win.title,
        }
      : null
  }, [phase, pointer, session.windows, ratio, toPhysical])

  const pixel = useMemo(() => {
    const x = Math.max(0, Math.min(session.width - 1, Math.floor(pointer.x * ratio)))
    const y = Math.max(0, Math.min(session.height - 1, Math.floor(pointer.y * ratio)))
    return { x, y, hex: toHex(session.sourceCtx.getImageData(x, y, 1, 1).data) }
  }, [pointer, ratio, session])

  const physicalSelection = useMemo(() => {
    if (!selection) return null
    const r = clampRect(
      {
        x: selection.x * ratio,
        y: selection.y * ratio,
        width: selection.width * ratio,
        height: selection.height * ratio,
      },
      session.width,
      session.height,
    )
    return {
      x: Math.round(r.x),
      y: Math.round(r.y),
      width: Math.round(r.width),
      height: Math.round(r.height),
    }
  }, [selection, ratio, session.width, session.height])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (!physicalSelection) return
    ctx.save()
    ctx.beginPath()
    ctx.rect(
      physicalSelection.x,
      physicalSelection.y,
      physicalSelection.width,
      physicalSelection.height,
    )
    ctx.clip()
    for (const shape of draft ? [...shapes, draft] : shapes) drawShape(ctx, shape, session.source)
    ctx.restore()
  }, [shapes, draft, physicalSelection, session.source])

  useLayoutEffect(() => {
    const el = toolbarRef.current
    if (el) setToolbarSize({ width: el.offsetWidth, height: el.offsetHeight })
  }, [phase, session.mode])

  useEffect(() => {
    if (text) requestAnimationFrame(() => textRef.current?.focus())
  }, [text !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  const flash = useCallback((icon: React.ReactNode, message: string, then?: () => void) => {
    setToast({ icon, message })
    window.setTimeout(() => {
      setToast(null)
      then?.()
    }, 1100)
  }, [])

  const textShape = useCallback(
    (draftText: TextDraft): Shape => ({
      kind: 'text',
      at: draftText.at,
      text: draftText.value,
      size: draftText.size,
      color: draftText.color,
      stroke: physicalStroke,
    }),
    [physicalStroke],
  )

  const commitText = useCallback(() => {
    if (text && text.value.trim()) commit([...shapes, textShape(text)])
    setText(null)
  }, [text, shapes, commit, textShape])

  const editText = useCallback(
    (index: number) => {
      const shape = shapes[index]
      if (shape?.kind !== 'text') return
      commit(shapes.filter((_, i) => i !== index))
      setSelected(null)
      setText({ at: shape.at, value: shape.text, size: shape.size, color: shape.color })
    },
    [shapes, commit],
  )

  const render = useCallback(
    (extra: Shape[]) => {
      const r = physicalSelection!
      const canvas = document.createElement('canvas')
      canvas.width = r.width
      canvas.height = r.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(session.source, r.x, r.y, r.width, r.height, 0, 0, r.width, r.height)
      ctx.translate(-r.x, -r.y)
      for (const shape of [...shapes, ...extra]) drawShape(ctx, shape, session.source)
      return new Uint8Array(ctx.getImageData(0, 0, r.width, r.height).data.buffer)
    },
    [physicalSelection, session.source, shapes],
  )

  const finish = useCallback(
    async (action: FinishAction) => {
      if (!physicalSelection || physicalSelection.width < 1 || physicalSelection.height < 1) return
      const pending = text && text.value.trim() ? [textShape(text)] : []
      setText(null)
      setSelected(null)
      const meta = {
        action,
        width: physicalSelection.width,
        height: physicalSelection.height,
        monitor: session.monitor,
        left: physicalSelection.x,
        top: physicalSelection.y,
      }
      setPhase('busy')
      localStorage.setItem('captu.uses', String(uses + 1))
      if (action !== 'ocr') {
        await ipc.finishCapture(render(pending), meta).catch(() => ipc.cancelCapture())
        return
      }
      setToast({ icon: <Loader2 className="animate-spin" />, message: t('overlay.reading') })
      try {
        const result = await ipc.finishCapture(render(pending), meta)
        const found = !!result.text?.trim()
        flash(
          found ? <Check className="text-[#34C759]" /> : <ScanText />,
          t(found ? 'overlay.textCopied' : 'overlay.noText'),
          () => ipc.cancelCapture(),
        )
      } catch {
        flash(<ScanText />, t('overlay.noText'), () => ipc.cancelCapture())
      }
    },
    [physicalSelection, text, textShape, session.monitor, render, flash, t, uses],
  )

  const startScroll = useCallback(() => {
    if (!physicalSelection) return
    const r = physicalSelection
    ipc.startScroll(session.monitor, r.x, r.y, r.width, r.height)
  }, [physicalSelection, session.monitor])

  const startRecord = useCallback(() => {
    if (!physicalSelection || physicalSelection.width < 8 || physicalSelection.height < 8) return
    const r = physicalSelection
    ipc.startRecord(session.monitor, r.x, r.y, r.width, r.height)
  }, [physicalSelection, session.monitor])

  const enterEditing = useCallback(
    (rect: Rect) => {
      setSelection(rect)
      setPhase(session.mode === 'text' ? 'busy' : 'editing')
    },
    [session.mode],
  )

  const ocrStarted = useRef(false)
  useEffect(() => {
    if (session.mode !== 'text' || phase !== 'busy' || !physicalSelection || ocrStarted.current)
      return
    ocrStarted.current = true
    finish('ocr')
  }, [session.mode, phase, physicalSelection, finish])

  const insideSelection = (p: Point) =>
    !!selection &&
    p.x >= selection.x &&
    p.x <= selection.x + selection.width &&
    p.y >= selection.y &&
    p.y <= selection.y + selection.height

  const shapeAt = useCallback(
    (p: Point) => {
      const at = toPhysical(p)
      for (let i = shapes.length - 1; i >= 0; i--) {
        if (hitTest(shapes[i], at, 6 * ratio)) return i
      }
      return null
    },
    [shapes, toPhysical, ratio],
  )

  const applyToSelected = useCallback(
    (patch: { color?: string; stroke?: StrokeSize; fill?: Fill }) => {
      if (selected === null) return
      const shape = shapes[selected]
      if (!shape) return
      if (patch.fill && !canFill(shape.kind)) return
      const next: Shape = {
        ...shape,
        ...(patch.color ? { color: patch.color } : {}),
        ...(patch.fill ? { fill: patch.fill } : {}),
        ...(patch.stroke
          ? shape.kind === 'text'
            ? { size: textSizes[patch.stroke] * ratio }
            : { stroke: strokeSizes[patch.stroke] * ratio }
          : {}),
      } as Shape
      commit(shapes.map((s, i) => (i === selected ? next : s)))
    },
    [selected, shapes, commit, ratio],
  )

  const chooseColor = useCallback(
    (next: string) => {
      setColor(next)
      applyToSelected({ color: next })
      if (selected === null) onMarkColor(next)
    },
    [applyToSelected, selected, onMarkColor],
  )

  const onMouseDown = (event: React.MouseEvent) => {
    if (event.button === 2) {
      event.preventDefault()
      if (phase === 'editing' && session.mode === 'area') {
        setSelection(null)
        setShapes([])
        setHistory([])
        setSelected(null)
        setText(null)
        setTool(null)
        setPhase('idle')
      } else if (phase !== 'busy') {
        ipc.cancelCapture()
      }
      return
    }
    if (event.button !== 0) return
    const p = { x: event.clientX, y: event.clientY }

    if (picking) {
      chooseColor(pixel.hex)
      rememberColor(pixel.hex)
      setRecent(recentColors())
      setPicking(false)
      return
    }

    if (phase === 'idle') {
      setAnchor(p)
      setSelection({ ...p, width: 0, height: 0 })
      setPhase('dragging')
      return
    }
    if (phase !== 'editing' || !insideSelection(p)) return
    if (text) {
      commitText()
      return
    }

    const hit = shapeAt(p)
    if (hit !== null) {
      setSelected(hit)
      setGesture({
        kind: 'shape',
        start: p,
        index: hit,
        origin: shapes[hit],
        moved: false,
        editOnClick: shapes[hit].kind === 'text' && (tool === 'text' || event.detail === 2),
      })
      return
    }
    if (!tool) return

    setSelected(null)
    const at = toPhysical(p)
    if (tool === 'text') {
      setText({ at, value: '', size: textSizes[stroke] * ratio, color })
      return
    }
    if (tool === 'step') {
      const n = shapes.filter((s) => s.kind === 'step').length + 1
      commit([...shapes, { kind: 'step', at, n, color, stroke: physicalStroke }])
      setSelected(shapes.length)
      return
    }
    setGesture({ kind: 'draw' })
    setDraft(
      tool === 'pen'
        ? { kind: 'pen', points: [at], color, stroke: physicalStroke }
        : {
            kind: tool,
            from: at,
            to: at,
            color,
            stroke: physicalStroke,
            ...(canFill(tool) ? { fill } : {}),
          },
    )
  }

  const onFrameDown = (event: React.MouseEvent) => {
    event.stopPropagation()
    if (event.button !== 0 || !selection) return
    const p = { x: event.clientX, y: event.clientY }
    if (text) commitText()
    const hit = shapeAt(p)
    if (hit !== null) {
      if (event.detail === 2 && shapes[hit].kind === 'text') {
        editText(hit)
        return
      }
      setSelected(hit)
      setGesture({
        kind: 'shape',
        start: p,
        index: hit,
        origin: shapes[hit],
        moved: false,
        editOnClick: false,
      })
      return
    }
    setSelected(null)
    setGesture({ kind: 'move', start: p, origin: selection })
  }

  const onMouseMove = (event: React.MouseEvent) => {
    const p = { x: event.clientX, y: event.clientY }
    setPointer(p)
    if (phase === 'dragging') {
      setSelection(normalize(anchor, p))
      return
    }
    if (!gesture) return
    if (gesture.kind === 'move') {
      const dx = p.x - gesture.start.x
      const dy = p.y - gesture.start.y
      setSelection({
        ...gesture.origin,
        x: Math.max(0, Math.min(viewW - gesture.origin.width, gesture.origin.x + dx)),
        y: Math.max(0, Math.min(viewH - gesture.origin.height, gesture.origin.y + dy)),
      })
    } else if (gesture.kind === 'resize') {
      setSelection(resizeRect(gesture.origin, gesture.handle, p))
    } else if (gesture.kind === 'handle') {
      if (!gesture.moved) {
        setHistory([...historyRef.current, shapesRef.current])
        setGesture({ ...gesture, moved: true })
      }
      const next = dragGrip(gesture.origin, gesture.grip, toPhysical(p))
      setShapes((s) => s.map((shape, i) => (i === gesture.index ? next : shape)))
    } else if (gesture.kind === 'text') {
      setText(
        (current) =>
          current && {
            ...current,
            at: {
              x: gesture.origin.x + (p.x - gesture.start.x) * ratio,
              y: gesture.origin.y + (p.y - gesture.start.y) * ratio,
            },
          },
      )
    } else if (gesture.kind === 'shape') {
      if (!gesture.moved && Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) < 3) return
      const moved = translateShape(
        gesture.origin,
        (p.x - gesture.start.x) * ratio,
        (p.y - gesture.start.y) * ratio,
      )
      if (!gesture.moved) {
        setHistory([...historyRef.current, shapesRef.current])
        setGesture({ ...gesture, moved: true })
      }
      setShapes((s) => s.map((shape, i) => (i === gesture.index ? moved : shape)))
    } else if (gesture.kind === 'draw' && draft) {
      const at = toPhysical(p)
      if (draft.kind === 'pen') setDraft({ ...draft, points: [...draft.points, at] })
      else if ('from' in draft)
        setDraft({ ...draft, to: event.shiftKey ? snap(draft.from, at, draft.kind) : at })
    }
  }

  const onMouseUp = () => {
    if (phase === 'dragging' && selection) {
      if (selection.width < MIN_SELECTION || selection.height < MIN_SELECTION) {
        enterEditing(hovered ?? { x: 0, y: 0, width: viewW, height: viewH })
      } else {
        enterEditing(selection)
      }
      return
    }
    if (gesture?.kind === 'draw' && draft) {
      const big =
        draft.kind === 'pen'
          ? draft.points.length > 1
          : 'from' in draft &&
            Math.hypot(draft.to.x - draft.from.x, draft.to.y - draft.from.y) > 3 * ratio
      if (big) {
        commit([...shapes, draft])
        setSelected(shapes.length)
      }
      setDraft(null)
    }
    if (gesture?.kind === 'shape' && !gesture.moved && gesture.editOnClick) {
      editText(gesture.index)
    }
    if (gesture?.kind === 'text') requestAnimationFrame(() => textRef.current?.focus())
    setGesture(null)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLTextAreaElement || event.defaultPrevented) return
      if (text) {
        if (event.key === 'Escape') setText(null)
        return
      }
      const key = event.key.toLowerCase()
      const ctrl = event.ctrlKey || event.metaKey
      if (key === 'escape') {
        if (picking) return setPicking(false)
        if (selected !== null) return setSelected(null)
        return void ipc.cancelCapture()
      }
      if (phase === 'busy') return

      if (phase === 'idle') {
        if (key === 'c' && !ctrl) {
          writeText(pixel.hex)
          rememberColor(pixel.hex)
          setRecent(recentColors())
          flash(
            <span className="size-3 rounded-[3px]" style={{ background: pixel.hex }} />,
            `${t('overlay.colorCopied')} ${pixel.hex}`,
          )
        } else if (key === 'enter') {
          enterEditing({ x: 0, y: 0, width: viewW, height: viewH })
        } else if (key.startsWith('arrow')) {
          const step = event.shiftKey ? 10 / ratio : 1 / ratio
          setPointer((p) => ({
            x: p.x + (key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0),
            y: p.y + (key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0),
          }))
        }
        return
      }
      if (phase !== 'editing') return

      if (session.mode === 'scroll') {
        if (key === 'enter') startScroll()
        return
      }
      if (session.mode === 'record') {
        if (key === 'enter') startRecord()
        return
      }
      const nudge = key.startsWith('arrow')
        ? {
            x: key === 'arrowleft' ? -1 : key === 'arrowright' ? 1 : 0,
            y: key === 'arrowup' ? -1 : key === 'arrowdown' ? 1 : 0,
          }
        : null

      if ((key === 'delete' || key === 'backspace') && selected !== null) {
        commit(shapes.filter((_, i) => i !== selected))
        setSelected(null)
      } else if (key === 'enter' && selected !== null && shapes[selected]?.kind === 'text') {
        editText(selected)
      } else if (ctrl && key === 'z') {
        event.preventDefault()
        undo()
      } else if (ctrl && key === 'c') {
        finish('copy')
      } else if (ctrl && key === 's') {
        event.preventDefault()
        finish('save')
      } else if (key === 'enter') {
        finish('copy')
      } else if (key === 'q' && !ctrl) {
        finish('stash')
      } else if (key === 'g' && !ctrl) {
        startRecord()
      } else if (!ctrl && toolKeys[key]) {
        setSelected(null)
        setTool((current) => (current === toolKeys[key] ? null : toolKeys[key]))
      } else if (nudge && selected !== null) {
        event.preventDefault()
        const step = event.shiftKey ? 10 : 1
        commit(
          shapes.map((s, i) =>
            i === selected ? translateShape(s, nudge.x * step, nudge.y * step) : s,
          ),
        )
      } else if (nudge && selection && !tool) {
        event.preventDefault()
        const step = event.shiftKey ? 10 : 1 / ratio
        setSelection({
          ...selection,
          x: selection.x + nudge.x * step,
          y: selection.y + nudge.y * step,
        })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    picking,
    text,
    phase,
    pixel,
    selection,
    selected,
    shapes,
    tool,
    ratio,
    session.mode,
    viewW,
    viewH,
    finish,
    flash,
    enterEditing,
    startScroll,
    startRecord,
    commit,
    undo,
    editText,
    t,
  ])

  const toolbarStyle = useMemo((): React.CSSProperties | undefined => {
    if (!selection) return undefined
    const gap = 8
    const { width, height } = toolbarSize
    let top = selection.y + selection.height + gap
    if (top + height > viewH - gap) top = selection.y - height - gap
    if (top < gap) top = selection.y + selection.height - height - gap
    const centered = selection.x + selection.width / 2 - width / 2
    const left = Math.max(gap, Math.min(viewW - width - gap, centered))
    return { top, left }
  }, [selection, toolbarSize, viewW, viewH])

  const loupePosition = useMemo(() => {
    const size = { w: 154, h: 210 }
    const left = pointer.x + 24 + size.w > viewW ? pointer.x - 24 - size.w : pointer.x + 24
    const top = pointer.y + 24 + size.h > viewH ? pointer.y - 24 - size.h : pointer.y + 24
    return { left, top }
  }, [pointer, viewW, viewH])

  const selectedBox = useMemo(() => {
    const shape = selected !== null ? shapes[selected] : null
    if (!shape) return null
    const b = shapeBounds(shape)
    const pad = 4
    return {
      left: b.x / ratio - pad,
      top: b.y / ratio - pad,
      width: b.width / ratio + pad * 2,
      height: b.height / ratio + pad * 2,
    }
  }, [selected, shapes, ratio])

  const overShape = phase === 'editing' && !text && !gesture && shapeAt(pointer) !== null
  const showGuides = phase === 'idle'
  const showLoupe = phase === 'idle' || phase === 'dragging' || picking
  const drawing = phase === 'editing' && !!tool && insideSelection(pointer)
  const cursor =
    phase === 'editing' && !picking
      ? overShape || gesture?.kind === 'shape'
        ? 'move'
        : drawing
          ? tool === 'text'
            ? 'text'
            : 'crosshair'
          : 'default'
      : 'crosshair'
  const hint =
    session.mode === 'text'
      ? 'overlay.hintText'
      : session.mode === 'scroll'
        ? 'overlay.hintScroll'
        : session.mode === 'record'
          ? 'overlay.hintRecord'
          : 'overlay.hint'

  const textCss = text
    ? (() => {
        const size = text.size / ratio
        const box = textBox(text.value || t('overlay.typeHere'), size)
        return {
          left: text.at.x / ratio,
          top: text.at.y / ratio,
          size,
          width: box.width + size * 0.6,
          height: box.height,
        }
      })()
    : null

  return (
    <div
      className="fixed inset-0 overflow-hidden"
      style={{ cursor }}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onContextMenu={(event) => event.preventDefault()}
    >
      <img
        src={session.image.src}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 size-full select-none"
      />
      <canvas
        ref={canvasRef}
        width={session.width}
        height={session.height}
        className="pointer-events-none absolute inset-0 size-full"
      />

      {phase === 'idle' && (
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-200 ease-out data-[shown=false]:opacity-0"
          data-shown={session.shown}
        >
          <div
            className="pointer-events-none absolute transition-[left,top,width,height] duration-75"
            style={
              hovered
                ? {
                    left: hovered.x,
                    top: hovered.y,
                    width: hovered.width,
                    height: hovered.height,
                    background: 'rgb(10 10 14 / 0.12)',
                    boxShadow: '0 0 0 9999px rgb(10 10 14 / 0.45)',
                    outline: '2px solid #FF3B30',
                    outlineOffset: -2,
                  }
                : { inset: 0, background: 'rgb(10 10 14 / 0.45)' }
            }
          >
            {hovered && (
              <div className="absolute top-2 left-2 flex max-w-[calc(100%-16px)] items-center gap-2 rounded-control bg-brand py-1 pr-2.5 pl-2 text-[12px] text-white shadow-float">
                <span className="truncate font-medium">{hovered.title || t('overlay.window')}</span>
                <span className="shrink-0 text-white/80">{t('overlay.clickWindow')}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {showGuides && (
        <>
          <div
            className="pointer-events-none absolute inset-x-0 h-px bg-white/55 shadow-[0_0_0_0.5px_rgb(0_0_0/0.35)]"
            style={{ top: Math.round(pointer.y) }}
          />
          <div
            className="pointer-events-none absolute inset-y-0 w-px bg-white/55 shadow-[0_0_0_0.5px_rgb(0_0_0/0.35)]"
            style={{ left: Math.round(pointer.x) }}
          />
        </>
      )}

      {selection && phase !== 'idle' && physicalSelection && (
        <SelectionFrame
          rect={selection}
          pixelWidth={physicalSelection.width}
          pixelHeight={physicalSelection.height}
          editable={phase === 'editing' && !picking && !text}
          movable={phase === 'editing' && !tool && !picking}
          onMoveDown={onFrameDown}
          onHandleDown={(handle) => setGesture({ kind: 'resize', handle, origin: selection })}
        />
      )}

      {selectedBox && selected !== null && shapes[selected] && (
        <>
          {gripsFor(shapes[selected]).length === 0 ||
          (shapes[selected].kind !== 'line' && shapes[selected].kind !== 'arrow') ? (
            <div
              className="pointer-events-none absolute z-20 rounded-[4px] outline-1 outline-white outline-dashed"
              style={{ ...selectedBox, boxShadow: '0 0 0 1px rgb(22 22 29 / 0.6)' }}
            />
          ) : null}
          {phase === 'editing' &&
            !text &&
            gripsFor(shapes[selected]).map(({ grip, at }) => (
              <span
                key={grip}
                onMouseDown={(event) => {
                  if (event.button !== 0) return
                  event.stopPropagation()
                  setGesture({
                    kind: 'handle',
                    index: selected,
                    grip,
                    origin: shapes[selected],
                    moved: false,
                  })
                }}
                className="absolute z-30 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-ink shadow-[0_0_0_1px_rgb(0_0_0/0.4)]"
                style={{
                  left: at.x / ratio,
                  top: at.y / ratio,
                  cursor:
                    grip === 'from' || grip === 'to'
                      ? 'crosshair'
                      : grip === 'nw' || grip === 'se'
                        ? 'nwse-resize'
                        : 'nesw-resize',
                }}
              />
            ))}
        </>
      )}

      {text && textCss && (
        <div
          className="absolute z-30 cursor-move rounded-[6px] p-1.5 outline-1 outline-white/80 outline-dashed"
          style={{ left: textCss.left - 6, top: textCss.top - 6 }}
          onMouseDown={(event) => {
            if (event.target !== event.currentTarget) return
            event.preventDefault()
            event.stopPropagation()
            setGesture({
              kind: 'text',
              start: { x: event.clientX, y: event.clientY },
              origin: text.at,
            })
          }}
        >
          <textarea
            ref={textRef}
            value={text.value}
            placeholder={t('overlay.typeHere')}
            rows={1}
            spellCheck={false}
            onMouseDown={(event) => event.stopPropagation()}
            onChange={(event) =>
              setText((current) => current && { ...current, value: event.target.value })
            }
            onBlur={commitText}
            onKeyDown={(event) => {
              event.stopPropagation()
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                commitText()
              } else if (event.key === 'Escape') {
                event.preventDefault()
                setText(null)
              }
            }}
            className="block resize-none overflow-hidden border-0 bg-transparent outline-none placeholder:text-white/50"
            style={{
              width: textCss.width,
              height: textCss.height,
              font: textFont(textCss.size),
              color: text.color,
              padding: textCss.size * 0.28,
              lineHeight: 1.25,
              caretColor: text.color,
            }}
          />
        </div>
      )}

      {phase === 'editing' && session.mode !== 'text' && (
        <Toolbar
          ref={toolbarRef}
          style={toolbarStyle}
          scrollMode={session.mode === 'scroll'}
          recordMode={session.mode === 'record'}
          onRecord={startRecord}
          tool={tool}
          color={selected !== null ? (shapes[selected]?.color ?? color) : color}
          stroke={stroke}
          recent={recent}
          fill={
            selected !== null && shapes[selected] && canFill(shapes[selected].kind)
              ? ((shapes[selected] as { fill?: Fill }).fill ?? 'none')
              : selected === null && canFill(tool)
                ? fill
                : null
          }
          onFill={(next) => {
            setFill(next)
            applyToSelected({ fill: next })
          }}
          canUndo={history.length > 0}
          onTool={(next) => {
            setSelected(null)
            setTool(next)
          }}
          onColor={chooseColor}
          onPickColor={() => setPicking(true)}
          onStroke={(next) => {
            setStroke(next)
            applyToSelected({ stroke: next })
          }}
          onUndo={undo}
          onAction={finish}
          onScroll={startScroll}
          onCancel={() => ipc.cancelCapture()}
        />
      )}

      {phase === 'editing' && session.mode === 'area' && uses < 3 && toolbarStyle && !tool && (
        <div
          className="pointer-events-none absolute z-40 animate-toast rounded-control border border-hud-line bg-hud px-3 py-1.5 text-[12px] text-hud-text shadow-float"
          style={{
            left: toolbarStyle.left,
            top:
              Number(toolbarStyle.top) + toolbarSize.height + 40 < viewH
                ? Number(toolbarStyle.top) + toolbarSize.height + 6
                : Number(toolbarStyle.top) - 34,
          }}
        >
          {t('overlay.firstHint')}
        </div>
      )}

      {showLoupe && pointer.x >= 0 && (
        <Loupe
          source={session.source}
          x={pixel.x}
          y={pixel.y}
          hex={pixel.hex}
          left={loupePosition.left}
          top={loupePosition.top}
          copyHint={t('overlay.copyColor')}
        />
      )}

      {picking && (
        <div className="pointer-events-none absolute inset-x-0 top-6 z-50 flex justify-center">
          <div className="rounded-panel border border-hud-line bg-hud px-3.5 py-2 text-[13px] text-hud-strong shadow-float">
            {t('overlay.pickHint')}
          </div>
        </div>
      )}

      {phase === 'idle' && (
        <div className="pointer-events-none absolute inset-x-0 top-6 flex justify-center">
          <div className="flex items-center gap-4 rounded-panel border border-hud-line bg-hud py-2 pr-2 pl-3.5 text-[13px] text-hud-strong shadow-float">
            <span>{t(hint)}</span>
            <span className="flex items-center gap-3 border-l border-hud-line pl-3 text-[12px] text-hud-muted">
              {session.mode === 'area' && (
                <span className="flex items-center gap-1.5">
                  <kbd className="rounded-[4px] border border-hud-line px-1.5 font-mono text-[11px] text-hud-strong">
                    Enter
                  </kbd>
                  {t('overlay.fullScreen')}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <kbd className="rounded-[4px] border border-hud-line px-1.5 font-mono text-[11px] text-hud-strong">
                  Esc
                </kbd>
                {t('overlay.exit')}
              </span>
            </span>
          </div>
        </div>
      )}

      {toast && (
        <div
          className="pointer-events-none absolute z-50 flex justify-center"
          style={
            selection && phase !== 'idle'
              ? {
                  left: selection.x,
                  width: selection.width,
                  top: selection.y + selection.height / 2 - 20,
                }
              : { left: 0, right: 0, bottom: 48 }
          }
        >
          <Toast icon={toast.icon}>{toast.message}</Toast>
        </div>
      )}
    </div>
  )
}

type OverlayWindowProps = {
  markColor: string
  onMarkColor: (color: string) => void
}

export const OverlayWindow = ({ markColor, onMarkColor }: OverlayWindowProps) => {
  const session = useOverlaySession()
  if (!session) return null
  return (
    <Editor
      key={session.session}
      session={session}
      markColor={markColor}
      onMarkColor={onMarkColor}
    />
  )
}
