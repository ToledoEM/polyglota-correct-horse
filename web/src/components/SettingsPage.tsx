import { useState } from 'react'
import { Field } from './controls'
import { RandomOrgKey } from './RandomOrgKey'
import { ThemePicker } from './ThemePicker'
import { STATIC } from '../lib/api'
import { MANAGERS, managerAddress } from '../lib/managers'
import { httpUrl, type Settings } from '../lib/settings'

export function SettingsPage(props: {
  settings: Settings
  serverKey: boolean
  apiKey: string
  onApiKey: (key: string) => void
  managerDefault: string
  onChange: (change: Partial<Settings>) => void
}) {
  const { settings, onChange } = props
  const address = managerAddress(settings.managerUrl, props.managerDefault)
  const [other, setOther] = useState(!MANAGERS.some(([, url]) => url === address))

  return (
    <>
      <div className="settings-head">
        <h1>Settings</h1>
      </div>
      <div className="settings-panel">
        <section className="card settings-section">
          <h3>Appearance</h3>
          <p className="muted small">Theme and mode are stored in this browser.</p>
          <ThemePicker />
          <label className="check">
            <input
              type="checkbox"
              checked={settings.underline}
              onChange={(event) => onChange({ underline: event.target.checked })}
            />
            Underline each word in a colour for its language
          </label>
          <p className="muted small">
            Only on screen: copied and downloaded passphrases are plain text. A word found in several
            of your languages gets the colour of one of them.
          </p>
        </section>

        <section className="card settings-section">
          <h3>Password manager</h3>
          <p className="muted small">The address behind the Open button. Copy a passphrase first, then paste it there.</p>
          <select
            aria-label="Password manager"
            value={other ? '' : address}
            onChange={(event) => {
              setOther(event.target.value === '')
              if (event.target.value) onChange({ managerUrl: event.target.value })
            }}
          >
            {MANAGERS.map(([name, url]) => (
              <option key={url} value={url}>
                {name}
              </option>
            ))}
            <option value="">Other address</option>
          </select>
          {other && (
            <Field label="Address" hint="For example your Vaultwarden. It must start with http:// or https://.">
              <input
                type="url"
                aria-label="Password manager address"
                value={address}
                aria-invalid={httpUrl(address) === null}
                onChange={(event) => onChange({ managerUrl: event.target.value })}
              />
            </Field>
          )}
        </section>

        {!STATIC && (
          <section className="card settings-section">
            <h3>Randomness</h3>
            <label className="check">
              <input
                type="checkbox"
                checked={settings.source === 'random.org'}
                onChange={(event) => onChange({ source: event.target.checked ? 'random.org' : 'local' })}
              />
              Mix in numbers from random.org
            </label>
            <p className="muted small">
              They are combined with this browser's own randomness, so random.org cannot work out a
              passphrase. The list then changes only when you press Regenerate, to save your daily
              quota.
            </p>
            {settings.source === 'random.org' && (
              <RandomOrgKey saved={props.apiKey} serverKey={props.serverKey} onSave={props.onApiKey} />
            )}
          </section>
        )}

        <section className="card settings-section">
          <h3>Second opinion</h3>
          <label className="check">
            <input
              type="checkbox"
              checked={settings.zxcvbn}
              onChange={(event) => onChange({ zxcvbn: event.target.checked })}
            />
            Check each passphrase with zxcvbn
          </label>
          <p className="muted small">
            A pattern checker that runs in this browser. It does not know most of these word lists,
            so it can rate a passphrase too high. Trust the entropy figure first.
          </p>
        </section>
      </div>
    </>
  )
}
