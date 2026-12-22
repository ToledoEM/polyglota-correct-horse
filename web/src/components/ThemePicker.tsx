import { useEffect, useRef, useState } from 'react'
import {
  loadTheme,
  onThemeChange,
  PRESET_NAMES,
  saveTheme,
  watchSystemMode,
  type ModePref,
  type PresetName,
} from '../lib/theme'

const MODES: { value: ModePref; label: string; icon: string }[] = [
  { value: 'system', label: 'System', icon: '◐' },
  { value: 'light', label: 'Light', icon: '☀' },
  { value: 'dark', label: 'Dark', icon: '☾' },
]

/** Compact in the sidebar, full in Settings. */
export function ThemePicker({ compact = false }: { compact?: boolean }) {
  const [pref, setPref] = useState(loadTheme)
  const latest = useRef(pref)

  useEffect(() => {
    latest.current = pref
  }, [pref])
  useEffect(() => watchSystemMode(() => latest.current), [])
  useEffect(() => onThemeChange(setPref), [])

  if (compact) {
    const i = MODES.findIndex((mode) => mode.value === pref.mode)
    const label = `Mode: ${MODES[i].label}`
    return (
      <button
        type="button"
        className="link theme-mode"
        onClick={() => saveTheme({ ...pref, mode: MODES[(i + 1) % MODES.length].value })}
        title={label}
        aria-label={label}
      >
        {MODES[i].icon}
      </button>
    )
  }

  return (
    <div className="theme-picker">
      <select
        aria-label="Theme"
        value={pref.preset}
        onChange={(event) => saveTheme({ ...pref, preset: event.target.value as PresetName })}
      >
        {PRESET_NAMES.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <div className="segmented" role="group" aria-label="Mode">
        {MODES.map((mode) => (
          <button
            key={mode.value}
            type="button"
            className={mode.value === pref.mode ? 'active' : ''}
            aria-pressed={mode.value === pref.mode}
            aria-label={mode.label}
            title={mode.label}
            onClick={() => saveTheme({ ...pref, mode: mode.value })}
          >
            {mode.icon}
          </button>
        ))}
      </div>
    </div>
  )
}
