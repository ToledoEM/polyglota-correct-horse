import { useState, type FormEvent } from 'react'
import { fetchUsage } from '../lib/api'

/** Asks for the random.org API key and accepts it only after random.org did. */
export function RandomOrgKey(props: {
  saved: string
  serverKey: boolean
  onSave: (key: string) => void
}) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState({ text: '', bad: false })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const key = value.trim()
    if (!key) return setMessage({ text: 'Enter your random.org API key.', bad: true })
    setBusy(true)
    try {
      const { requestsLeft } = await fetchUsage(key)
      props.onSave(key)
      setValue('')
      setMessage({
        text: `Key accepted. ${requestsLeft.toLocaleString('en')} requests left today.`,
        bad: false,
      })
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      setMessage({ text: `Key not saved: ${reason}.`, bad: true })
    }
    setBusy(false)
  }

  const status = props.saved
    ? `Using your key ending in ${props.saved.slice(-4)}.`
    : props.serverKey
      ? 'Using the key set on the server. You can add your own instead.'
      : 'random.org needs an API key. Until you add one, only this browser\'s randomness is used.'

  return (
    <form className="field" onSubmit={submit}>
      <span>random.org API key</span>
      <span className={props.saved || props.serverKey ? 'muted small' : 'error'}>{status}</span>
      <div className="toolbar">
        <input
          type="password"
          className="grow"
          aria-label="random.org API key"
          placeholder="00000000-0000-0000-0000-000000000000"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <button type="submit" disabled={busy}>
          {busy ? 'Checking' : 'Save key'}
        </button>
        {props.saved && (
          <button
            type="button"
            className="danger-outline"
            onClick={() => {
              props.onSave('')
              setMessage({ text: 'Key removed from this browser.', bad: false })
            }}
          >
            Remove key
          </button>
        )}
      </div>
      {message.text && (
        <span className={message.bad ? 'error' : 'muted small'} role="status">
          {message.text}
        </span>
      )}
      <span className="muted small">
        Get a free key at{' '}
        <a href="https://api.random.org/dashboard" target="_blank" rel="noopener noreferrer">
          api.random.org
        </a>
        . It is stored in this browser and sent only to this app's server, which uses it to ask
        random.org and does not store it.
      </span>
    </form>
  )
}
