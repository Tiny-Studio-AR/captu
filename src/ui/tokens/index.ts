export const brand = {
  red: '#FF3B30',
  ink: '#16161D',
} as const

export const markColors = [
  '#FF3B30',
  '#FFCC00',
  '#34C759',
  '#0A84FF',
  '#16161D',
  '#FFFFFF',
] as const

export type MarkColor = (typeof markColors)[number]

export const strokeSizes = { s: 3, m: 5, l: 8 } as const

export type StrokeSize = keyof typeof strokeSizes
