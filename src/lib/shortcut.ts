const modifierOrder = ['CommandOrControl', 'Alt', 'Shift', 'Super'] as const

const keyName = (event: KeyboardEvent): string | null => {
  const { code } = event
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit[0-9]$/.test(code)) return code.slice(5)
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code
  const named: Record<string, string> = {
    PrintScreen: 'PrintScreen',
    Space: 'Space',
    Insert: 'Insert',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
  }
  return named[code] ?? null
}

export const acceleratorFromEvent = (event: KeyboardEvent): string | null => {
  const key = keyName(event)
  if (!key) return null
  const modifiers = [
    event.ctrlKey && 'CommandOrControl',
    event.altKey && 'Alt',
    event.shiftKey && 'Shift',
    event.metaKey && 'Super',
  ].filter(Boolean) as string[]
  const standalone = key === 'PrintScreen' || key.startsWith('F')
  if (!modifiers.length && !standalone) return null
  return [...modifierOrder.filter((m) => modifiers.includes(m)), key].join('+')
}

export const shortcutParts = (accelerator: string) =>
  accelerator
    ? accelerator
        .split('+')
        .map((part) =>
          part === 'CommandOrControl'
            ? 'Ctrl'
            : part === 'Super'
              ? 'Win'
              : part === 'PrintScreen'
                ? 'Impr Pant'
                : part,
        )
    : []
