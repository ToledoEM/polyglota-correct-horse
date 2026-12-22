import { useEffect, useState } from 'react'
import {
  loadTheme,
  onThemeChange,
  PRESET_NAMES,
  saveTheme,
  type ModePref,
  type PresetName,
} from '../lib/theme'

const MODES: { value: ModePref; label: string; icon: string }[] = [
  { value: 'system', label: 'System', icon: '◐' },
  { value: 'light', label: 'Light', icon: '☀' },
  { value: 'dark', label: 'Dark', icon: '☾' },
]

export function ThemePicker() {
  const [pref, setPref] = useState(loadTheme)

  useEffect(() => onThemeChange(setPref), [])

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
