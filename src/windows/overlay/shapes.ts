export type Point = { x: number; y: number }

export type Rect = { x: number; y: number; width: number; height: number }

export type Tool = 'rect' | 'ellipse' | 'line' | 'arrow' | 'pen' | 'blur' | 'text' | 'step'

export type Fill = 'none' | 'soft' | 'solid'

export const fillOrder: Fill[] = ['none', 'soft', 'solid']

export const canFill = (kind: Tool | Shape['kind'] | null | undefined) =>
  kind === 'rect' || kind === 'ellipse'

type Base = { color: string; stroke: number }

export type Shape =
  | (Base & {
      kind: 'rect' | 'ellipse' | 'line' | 'arrow' | 'blur'
      from: Point
      to: Point
      fill?: Fill
    })
  | (Base & { kind: 'pen'; points: Point[] })
  | (Base & { kind: 'text'; at: Point; text: string; size: number })
  | (Base & { kind: 'step'; at: Point; n: number })

export const normalize = (a: Point, b: Point): Rect => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
})

export const clampRect = (r: Rect, width: number, height: number): Rect => {
  const x = Math.max(0, Math.min(r.x, width))
  const y = Math.max(0, Math.min(r.y, height))
  return {
    x,
    y,
    width: Math.max(0, Math.min(r.x + r.width, width) - x),
    height: Math.max(0, Math.min(r.y + r.height, height) - y),
  }
}

const contrastFor = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.6 ? '#16161D' : '#FFFFFF'
}

const drawArrow = (ctx: CanvasRenderingContext2D, from: Point, to: Point, stroke: number) => {
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const head = Math.min(stroke * 3.2 + 10, length * 0.6)
  const spread = Math.PI / 7
  const base = { x: to.x - Math.cos(angle) * head * 0.8, y: to.y - Math.sin(angle) * head * 0.8 }
  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.lineTo(base.x, base.y)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(to.x, to.y)
  ctx.lineTo(to.x - Math.cos(angle - spread) * head, to.y - Math.sin(angle - spread) * head)
  ctx.lineTo(to.x - Math.cos(angle + spread) * head, to.y - Math.sin(angle + spread) * head)
  ctx.closePath()
  ctx.fill()
}

const pixelate = (
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  r: Rect,
  block: number,
) => {
  if (r.width < 2 || r.height < 2) return
  const w = Math.max(1, Math.ceil(r.width / block))
  const h = Math.max(1, Math.ceil(r.height / block))
  const small = new OffscreenCanvas(w, h)
  const sctx = small.getContext('2d')!
  sctx.imageSmoothingEnabled = true
  sctx.drawImage(source, r.x, r.y, r.width, r.height, 0, 0, w, h)
  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(small, 0, 0, w, h, r.x, r.y, r.width, r.height)
  ctx.restore()
}

export const textFont = (size: number) => `600 ${size}px ${markFont}`

export const markFont = `'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif`

let measureCtx: CanvasRenderingContext2D | null = null

export const textBox = (text: string, size: number) => {
  measureCtx ??= document.createElement('canvas').getContext('2d')!
  measureCtx.font = textFont(size)
  const lines = text.split('\n')
  const width = Math.max(...lines.map((line) => measureCtx!.measureText(line || ' ').width))
  const pad = size * 0.28
  return { width: width + pad * 2, height: lines.length * size * 1.25 + pad * 2 }
}

export const stepRadius = (stroke: number) => 10 + stroke * 2.2

export const shapeBounds = (shape: Shape): Rect => {
  switch (shape.kind) {
    case 'pen': {
      const xs = shape.points.map((p) => p.x)
      const ys = shape.points.map((p) => p.y)
      return normalize(
        { x: Math.min(...xs), y: Math.min(...ys) },
        { x: Math.max(...xs), y: Math.max(...ys) },
      )
    }
    case 'text': {
      const box = textBox(shape.text, shape.size)
      return { x: shape.at.x, y: shape.at.y, ...box }
    }
    case 'step': {
      const r = stepRadius(shape.stroke)
      return { x: shape.at.x - r, y: shape.at.y - r, width: r * 2, height: r * 2 }
    }
    default:
      return normalize(shape.from, shape.to)
  }
}

const distanceToSegment = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

export const hitTest = (shape: Shape, p: Point, tolerance: number) => {
  const reach = shape.stroke / 2 + tolerance
  switch (shape.kind) {
    case 'line':
    case 'arrow':
      return distanceToSegment(p, shape.from, shape.to) <= reach
    case 'pen':
      return shape.points.some((point, i) => {
        const next = shape.points[i + 1]
        return next
          ? distanceToSegment(p, point, next) <= reach
          : Math.hypot(p.x - point.x, p.y - point.y) <= reach
      })
    case 'rect':
    case 'ellipse': {
      const r = shapeBounds(shape)
      if (shape.fill && shape.fill !== 'none') {
        return (
          p.x >= r.x - reach &&
          p.x <= r.x + r.width + reach &&
          p.y >= r.y - reach &&
          p.y <= r.y + r.height + reach
        )
      }
      const inside =
        p.x >= r.x - reach &&
        p.x <= r.x + r.width + reach &&
        p.y >= r.y - reach &&
        p.y <= r.y + r.height + reach
      const core =
        p.x > r.x + reach &&
        p.x < r.x + r.width - reach &&
        p.y > r.y + reach &&
        p.y < r.y + r.height - reach
      return inside && !core
    }
    default: {
      const r = shapeBounds(shape)
      return (
        p.x >= r.x - tolerance &&
        p.x <= r.x + r.width + tolerance &&
        p.y >= r.y - tolerance &&
        p.y <= r.y + r.height + tolerance
      )
    }
  }
}

export const translateShape = (shape: Shape, dx: number, dy: number): Shape => {
  const move = (p: Point) => ({ x: p.x + dx, y: p.y + dy })
  switch (shape.kind) {
    case 'pen':
      return { ...shape, points: shape.points.map(move) }
    case 'text':
    case 'step':
      return { ...shape, at: move(shape.at) }
    default:
      return { ...shape, from: move(shape.from), to: move(shape.to) }
  }
}

const fillPath = (ctx: CanvasRenderingContext2D, fill: Fill | undefined) => {
  if (!fill || fill === 'none') return
  ctx.save()
  ctx.globalAlpha = fill === 'soft' ? 0.3 : 1
  ctx.fill()
  ctx.restore()
}

export const drawShape = (
  ctx: CanvasRenderingContext2D,
  shape: Shape,
  source: CanvasImageSource,
) => {
  ctx.save()
  ctx.strokeStyle = shape.color
  ctx.fillStyle = shape.color
  ctx.lineWidth = shape.stroke
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  switch (shape.kind) {
    case 'rect': {
      const r = normalize(shape.from, shape.to)
      ctx.beginPath()
      ctx.roundRect(r.x, r.y, r.width, r.height, Math.min(shape.stroke, 6))
      fillPath(ctx, shape.fill)
      ctx.stroke()
      break
    }
    case 'ellipse': {
      const r = normalize(shape.from, shape.to)
      ctx.beginPath()
      ctx.ellipse(
        r.x + r.width / 2,
        r.y + r.height / 2,
        r.width / 2,
        r.height / 2,
        0,
        0,
        Math.PI * 2,
      )
      fillPath(ctx, shape.fill)
      ctx.stroke()
      break
    }
    case 'line':
      ctx.beginPath()
      ctx.moveTo(shape.from.x, shape.from.y)
      ctx.lineTo(shape.to.x, shape.to.y)
      ctx.stroke()
      break
    case 'arrow':
      drawArrow(ctx, shape.from, shape.to, shape.stroke)
      break
    case 'pen': {
      const [first, ...rest] = shape.points
      if (!first) break
      ctx.beginPath()
      ctx.moveTo(first.x, first.y)
      rest.forEach((p, i) => {
        const next = rest[i + 1]
        if (next) ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2)
        else ctx.lineTo(p.x, p.y)
      })
      ctx.stroke()
      break
    }
    case 'blur':
      pixelate(ctx, source, normalize(shape.from, shape.to), Math.max(8, shape.stroke * 3))
      break
    case 'text': {
      ctx.font = textFont(shape.size)
      ctx.textBaseline = 'top'
      const pad = shape.size * 0.28
      shape.text.split('\n').forEach((line, i) => {
        const y = shape.at.y + i * shape.size * 1.25
        if (shape.color === '#FFFFFF' || shape.color === '#FFCC00') {
          ctx.lineWidth = Math.max(2, shape.size * 0.12)
          ctx.strokeStyle = '#16161D'
          ctx.strokeText(line, shape.at.x + pad, y + pad)
        }
        ctx.fillText(line, shape.at.x + pad, y + pad)
      })
      break
    }
    case 'step': {
      const radius = stepRadius(shape.stroke)
      ctx.beginPath()
      ctx.arc(shape.at.x, shape.at.y, radius, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = contrastFor(shape.color)
      ctx.font = `700 ${Math.round(radius * 1.1)}px ${markFont}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(shape.n), shape.at.x, shape.at.y + radius * 0.06)
      break
    }
  }
  ctx.restore()
}
