const KEY = 'captu.recentColors'
const MAX = 8

export const recentColors = (): string[] => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((c) => typeof c === 'string').slice(0, MAX) : []
  } catch {
    return []
  }
}

export const rememberColor = (hex: string) => {
  const color = hex.toUpperCase()
  const next = [color, ...recentColors().filter((c) => c !== color)].slice(0, MAX)
  localStorage.setItem(KEY, JSON.stringify(next))
}
